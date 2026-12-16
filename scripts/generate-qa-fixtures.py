"""Synthetic staging upload fixtures; no real identity or business documents."""
import argparse
from pathlib import Path
import subprocess
from PIL import Image, ImageDraw, ImageFont


def font(size):
    try:
        return ImageFont.truetype("DejaVuSans-Bold.ttf", size)
    except OSError:
        return ImageFont.load_default()


def card(path, title, color, portrait=False):
    image = Image.new("RGB", (960, 720), color)
    draw = ImageDraw.Draw(image)
    draw.rectangle((20, 20, 940, 700), outline="white", width=5)
    draw.text((480, 55), "TRUE CASTING - QA ONLY", fill="white", font=font(38), anchor="mt")
    if portrait:
        draw.ellipse((365, 150, 595, 380), fill="#d6bd9d")
        draw.rounded_rectangle((285, 375, 675, 565), radius=70, fill="#839bad")
        draw.ellipse((420, 247, 440, 267), fill="#384354")
        draw.ellipse((520, 247, 540, 267), fill="#384354")
    else:
        draw.rectangle((150, 155, 810, 530), outline="white", width=4)
        draw.text((480, 280), "SYNTHETIC TEST DOCUMENT", fill="white", font=font(30), anchor="mm")
        draw.text((480, 340), "NO LEGAL OR IDENTITY VALIDITY", fill="white", font=font(25), anchor="mm")
    draw.text((480, 610), title, fill="white", font=font(30), anchor="mm")
    draw.text((480, 655), "NOT REAL - STAGING UPLOAD TEST ONLY", fill="white", font=font(24), anchor="mm")
    if path.suffix == ".pdf":
        image.save(path, "PDF", resolution=120)
    else:
        image.save(path, quality=90)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    out = parser.parse_args().output
    out.mkdir(parents=True, exist_ok=True)
    for name, title, color in [
        ("headshot-1", "Headshot 1", "#34496b"),
        ("headshot-2", "Headshot 2", "#4a516b"),
        ("headshot-3", "Headshot 3", "#4c655e"),
        ("selfie", "Selfie upload placeholder", "#6b4a55"),
        ("profile-photo", "Profile photo", "#425b68"),
        ("banner", "Banner upload", "#40556c"),
    ]:
        card(out / f"{name}.jpg", title, color, True)
    for name, title in [
        ("identity-test", "Identity upload placeholder"),
        ("business-proof-test", "Business proof upload placeholder"),
    ]:
        card(out / f"{name}.jpg", title, "#3a465c")
        card(out / f"{name}.pdf", title, "#3a465c")
    for name in ("audition", "showreel"):
        subprocess.run([
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
            "-loop", "1", "-i", str(out / "headshot-1.jpg"),
            "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
            "-t", "5", "-c:v", "libx264", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-movflags", "+faststart", str(out / f"{name}.mp4")
        ], check=True)
    (out / "README.txt").write_text(
        "QA ONLY - no genuine identity data. Use in staging for upload tests only.\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
