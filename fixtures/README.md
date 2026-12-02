# Fixtures

Small sample files used by the tests (`docs/dev/DEVELOPMENT.md` §4). Each file has one line here saying what it is for.

| File | What it is for |
| --- | --- |
| `mislabelled/photo.jpg` | A 16x16 HEIC image named `.jpg`: checks that the file kind is detected from content, not the extension (FND-02). Generated with Python 3.14.5, pillow 13.0.0 and pillow-heif 1.9.0: `pillow_heif.register_heif_opener(); Image.new("RGB", (16, 16), (11, 79, 74)).save("photo.jpg", format="HEIF")` |
