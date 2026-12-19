#!/usr/bin/env bash
# Downloads the pinned source archives of sources.sh into a folder and checks their SHA-256. These
# are the archives the builds use and that the deps-<date> release republishes.
#
#   bash deps/fetch-sources.sh <folder>

. "$(dirname "${BASH_SOURCE[0]}")/common.sh"

OUT=$1
mkdir -p "$OUT"

fetch() {
  local name=$1 url=$2 sha256=$3
  curl --fail --silent --show-error --location --retry 3 --output "$OUT/$name" "$url"
  verify "$OUT/$name" "$sha256"
  echo "$name: verified"
}

fetch "ffmpeg-$FFMPEG_VERSION.tar.xz" "$FFMPEG_URL" "$FFMPEG_SHA256"
fetch "libvpx-$LIBVPX_VERSION.tar.gz" "$LIBVPX_URL" "$LIBVPX_SHA256"
fetch "lame-$LAME_VERSION.tar.gz" "$LAME_URL" "$LAME_SHA256"
fetch "opus-$OPUS_VERSION.tar.gz" "$OPUS_URL" "$OPUS_SHA256"
fetch "libogg-$LIBOGG_VERSION.tar.xz" "$LIBOGG_URL" "$LIBOGG_SHA256"
fetch "libvorbis-$LIBVORBIS_VERSION.tar.xz" "$LIBVORBIS_URL" "$LIBVORBIS_SHA256"
fetch "dav1d-$DAV1D_VERSION.tar.xz" "$DAV1D_URL" "$DAV1D_SHA256"
fetch "qpdf-$QPDF_VERSION.tar.gz" "$QPDF_URL" "$QPDF_SHA256"
fetch "zlib-$ZLIB_VERSION.tar.xz" "$ZLIB_URL" "$ZLIB_SHA256"
fetch "libjpeg-turbo-$LIBJPEG_TURBO_VERSION.tar.gz" "$LIBJPEG_TURBO_URL" "$LIBJPEG_TURBO_SHA256"
fetch "libheif-$LIBHEIF_VERSION.tar.gz" "$LIBHEIF_URL" "$LIBHEIF_SHA256"
fetch "libde265-$LIBDE265_VERSION.tar.gz" "$LIBDE265_URL" "$LIBDE265_SHA256"

# The commit id is the pin: git checks that the content matches it.
clone=$(mktemp -d)
git clone --quiet --no-checkout "$X264_GIT" "$clone"
git -C "$clone" archive --format=tar --prefix="x264-$X264_COMMIT/" "$X264_COMMIT" |
  xz -9 >"$OUT/x264-$X264_COMMIT.tar.xz"
rm -rf "$clone"
echo "x264-$X264_COMMIT.tar.xz: archived from its commit"

# The vcpkg ports libheif is built with: their patches and build recipes, at the pinned commit.
clone=$(mktemp -d)
git clone --quiet --no-checkout --filter=blob:none "$VCPKG_GIT" "$clone"
git -C "$clone" archive --format=tar --prefix="vcpkg-ports-$VCPKG_COMMIT/" "$VCPKG_COMMIT"   ports/libheif ports/libde265 ports/dav1d |
  xz -9 >"$OUT/vcpkg-ports-$VCPKG_COMMIT.tar.xz"
rm -rf "$clone"
echo "vcpkg-ports-$VCPKG_COMMIT.tar.xz: archived from its commit"
