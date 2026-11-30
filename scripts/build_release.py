"""Build the GitHub Pages edition from the game and the four verified BGM tracks."""

import argparse
import base64
import concurrent.futures
import hashlib
import html
import http.cookiejar
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import zipfile


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "Whitechapel_v8_2.html"
ITCH_PAGE = (
    "https://assetsmithy.itch.io/"
    "3-free-victorian-mystery-music-tracks-gothic-detective-sampler-royalty-free"
)
DIRECT_TRACKS = {
    "lobby.mp3": (
        "https://bgm.kurashi-dougu-memo.com/_emdash/api/media/file/01M7JASWXT9YTHXXQ6M3C77F6Z.mp3",
        "https://bgm.kurashi-dougu-memo.com/en/tracks/kiri-no-london-no-tokeidai",
    ),
    "investigation.mp3": (
        "https://www.scottbuckley.com.au/library/wp-content/uploads/2019/01/"
        "sb_intervention_nomelody.mp3",
        "https://www.scottbuckley.com.au/library/intervention/",
    ),
}
LOOP_TRACKS = {
    "night.ogg": "Loops/OGG/Manor at Night (Loop).ogg",
    "pursuit.ogg": "Loops/OGG/The Ticking Mystery (Loop).ogg",
}
SHA256 = {
    "lobby.mp3": "02fb6c8e2b73c6905fd6d4974f648d80658b7180b952ddcb1d10574cfa461082",
    "investigation.mp3": "decafaf069940c9e0038c54d707a7dd27903ec91e661c1b46dbbb705c44e934c",
    "night.ogg": "1dcf08780208d9b44dbc7d80dd18f4746391724c1ecf805e0432e5e2f3fd00d4",
    "pursuit.ogg": "fd220165d7d1f4f8aa04e04c328229e5c6e0f4e80a48808bc76efe503b63e982",
}


def download(url, destination, referer):
    headers = {"User-Agent": "Mozilla/5.0", "Referer": referer}
    if destination.name == "investigation.mp3":
        # The official media endpoint serves this file to audio range requests.
        headers["Range"] = "bytes=0-"
    request = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=90) as response:
            with destination.open("wb") as output:
                shutil.copyfileobj(response, output)
    except urllib.error.HTTPError as error:
        raise RuntimeError(f"下載 {destination.name} 失敗（HTTP {error.code}）") from None
    except OSError as error:
        # The archive download URL is signed. Keep it out of build logs.
        raise RuntimeError(f"下載 {destination.name} 失敗（{type(error).__name__}）") from None


def download_loops(directory):
    browser = urllib.request.build_opener(
        urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar())
    )
    browser.addheaders = [("User-Agent", "Mozilla/5.0")]
    with browser.open(ITCH_PAGE, timeout=30) as response:
        page = response.read().decode("utf-8")
    match = re.search(r'<meta name="csrf_token" value="([^"]+)"', page)
    if not match:
        raise RuntimeError("找不到 AssetSmithy 下載頁的表單資訊。")
    endpoint = f"{ITCH_PAGE}/file/20147602?source=view_game&as_props=1&after_download_lightbox=true"
    body = urllib.parse.urlencode({"csrf_token": html.unescape(match[1])}).encode()
    request = urllib.request.Request(
        endpoint,
        data=body,
        headers={"Referer": ITCH_PAGE, "X-Requested-With": "XMLHttpRequest"},
    )
    with browser.open(request, timeout=30) as response:
        archive_url = json.load(response)["url"]
    archive_path = directory / "AssetSmithy.zip"
    download(archive_url, archive_path, ITCH_PAGE)
    with zipfile.ZipFile(archive_path) as archive:
        for filename, member in LOOP_TRACKS.items():
            (directory / filename).write_bytes(archive.read(member))


def download_tracks(directory):
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        downloads = [
            pool.submit(download, url, directory / filename, referer)
            for filename, (url, referer) in DIRECT_TRACKS.items()
        ]
        downloads.append(pool.submit(download_loops, directory))
        failures = []
        for result in downloads:
            try:
                result.result()
            except (OSError, ValueError, RuntimeError, zipfile.BadZipFile) as error:
                failures.append(str(error))
        if failures:
            raise RuntimeError("\n".join(failures))


def encode_audio(contents, media_type):
    return [media_type, base64.b64encode(contents).decode("ascii")]


def prepare_audio(bgm_directory, temporary_directory, ffmpeg):
    tracks = {}
    for filename, expected in SHA256.items():
        contents = (bgm_directory / filename).read_bytes()
        if hashlib.sha256(contents).hexdigest() != expected:
            raise ValueError(f"{filename} 的 SHA-256 與正式版來源不符。")
        media_type = "audio/ogg" if filename.endswith(".ogg") else "audio/mpeg"
        tracks[filename] = encode_audio(contents, media_type)
        print(f"已確認 {filename}", flush=True)
    for filename in LOOP_TRACKS:
        fallback = (temporary_directory / filename).with_suffix(".mp3")
        subprocess.run(
            [ffmpeg, "-v", "error", "-i", str(bgm_directory / filename), "-map", "0:a:0",
             "-c:a", "libmp3lame", "-b:a", "320k", "-write_xing", "1", str(fallback)],
            check=True,
        )
        tracks[fallback.name] = encode_audio(fallback.read_bytes(), "audio/mpeg")
    return tracks


def write_release(output, tracks):
    game = SOURCE.read_text(encoding="utf-8")
    marker = "const BGM_TRACKS="
    original = "d.a.src=new URL('audio/bgm/'+file,document.baseURI).href;"
    if game.count(marker) != 1 or game.count(original) != 1:
        raise ValueError("找不到唯一的 BGM 載入點。請確認來源版本。")
    player = "const releaseBGM=" + json.dumps(tracks, separators=(",", ":")) + ";\n"
    player += """const releaseBGMUrls = new Map();
function releaseMusicUrl(filename) {
  if (!releaseBGMUrls.has(filename)) {
    const [type, encoded] = releaseBGM[filename];
    const bytes = atob(encoded);
    const contents = new Uint8Array(bytes.length);
    for (let index = 0; index < bytes.length; index++) contents[index] = bytes.charCodeAt(index);
    releaseBGMUrls.set(filename, URL.createObjectURL(new Blob([contents], {type})));
  }
  return releaseBGMUrls.get(filename);
}
"""
    game = game.replace(marker, player + marker).replace(original, "d.a.src=releaseMusicUrl(file);")
    assets = output / "assets"
    assets.mkdir(parents=True, exist_ok=True)
    for filename in ("whitechapel-cover.webp", "whitechapel-envelope.webp"):
        shutil.copyfile(ROOT / "assets" / filename, assets / filename)
    (output / "index.html").write_text(game, encoding="utf-8")
    print(f"正式版已產生於 {output}", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    inputs = parser.add_mutually_exclusive_group(required=True)
    inputs.add_argument("--bgm-dir", type=Path, help="使用本機已驗證的四首 BGM")
    inputs.add_argument("--download", action="store_true", help="從作者站下載四首 BGM")
    parser.add_argument("--output", type=Path, default=ROOT / "release")
    parser.add_argument("--ffmpeg", default="ffmpeg")
    options = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="whitechapel-bgm-") as temporary:
        working = Path(temporary)
        if options.download:
            download_tracks(working)
        tracks = prepare_audio(working if options.download else options.bgm_dir, working, options.ffmpeg)
        write_release(options.output, tracks)


if __name__ == "__main__":
    main()
