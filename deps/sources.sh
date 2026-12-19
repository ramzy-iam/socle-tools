# Pinned sources of the sidecars that deps.yml builds (docs/dev/ARCHITECTURE.md §8). Every archive
# is checked against its SHA-256 before use, and republished unchanged in the deps-<date> release
# next to the binaries built from it. x264 has no releases: it is pinned to a commit of its stable
# branch and republished as a `git archive` of that commit.
#
# Read by fetch-sources.sh and scripts/update-sidecar-manifest.js (`<BINARY>_VERSION`): plain
# `NAME=value` lines only.

FFMPEG_VERSION=8.1.4
FFMPEG_URL=https://ffmpeg.org/releases/ffmpeg-8.1.4.tar.xz
FFMPEG_SHA256=8155bdaf6640bfcec206d543a152832d1737a225eb64edf7d9e4f912f0f04bac

X264_COMMIT=b35605ace3ddf7c1a5d67a2eb553f034aef41d55
X264_GIT=https://code.videolan.org/videolan/x264.git

LIBVPX_VERSION=1.17.0
LIBVPX_URL=https://github.com/webmproject/libvpx/archive/refs/tags/v1.17.0.tar.gz
LIBVPX_SHA256=1020f184046187baa2985dbde38e0691f49c44088bca7a1842b0236c6081dc0a

LAME_VERSION=3.100
LAME_URL=https://downloads.sourceforge.net/project/lame/lame/3.100/lame-3.100.tar.gz
LAME_SHA256=ddfe36cab873794038ae2c1210557ad34857a4b6bdc515785d1da9e175b1da1e

OPUS_VERSION=1.5.2
OPUS_URL=https://downloads.xiph.org/releases/opus/opus-1.5.2.tar.gz
OPUS_SHA256=65c1d2f78b9f2fb20082c38cbe47c951ad5839345876e46941612ee87f9a7ce1

LIBOGG_VERSION=1.3.6
LIBOGG_URL=https://downloads.xiph.org/releases/ogg/libogg-1.3.6.tar.xz
LIBOGG_SHA256=5c8253428e181840cd20d41f3ca16557a9cc04bad4a3d04cce84808677fa1061

LIBVORBIS_VERSION=1.3.7
LIBVORBIS_URL=https://downloads.xiph.org/releases/vorbis/libvorbis-1.3.7.tar.xz
LIBVORBIS_SHA256=b33cc4934322bcbf6efcbacf49e3ca01aadbea4114ec9589d1b1e9d20f72954b

DAV1D_VERSION=1.5.5
DAV1D_URL=https://downloads.videolan.org/pub/videolan/dav1d/1.5.5/dav1d-1.5.5.tar.xz
DAV1D_SHA256=ca96b1d0ba3f01f55de7231d775892b64994ba061aaeeaaa4f662a390b3abf9e

QPDF_VERSION=12.4.2
QPDF_URL=https://github.com/qpdf/qpdf/releases/download/v12.4.2/qpdf-12.4.2.tar.gz
QPDF_SHA256=8a58af5b6141319287c1883bec8bd1bd545b7567b7fc5e6ce5d25a1c85f36397

ZLIB_VERSION=1.4
ZLIB_URL=https://github.com/madler/zlib/releases/download/v1.4/zlib-1.4.tar.xz
ZLIB_SHA256=4f11c512053d7bab8d9e9b89bde3575add3e4c50a383b42ef6cb837035fc5a7c

LIBJPEG_TURBO_VERSION=3.2.1
LIBJPEG_TURBO_URL=https://github.com/libjpeg-turbo/libjpeg-turbo/releases/download/3.2.1/libjpeg-turbo-3.2.1.tar.gz
LIBJPEG_TURBO_SHA256=c27ad72a68da151177929aa969ae773a2da5ac2af9ce946079314fdac8cece7f

# libheif and its HEVC decoder libde265 are linked into the app itself (deps/libraries.json), built
# by vcpkg at VCPKG_COMMIT with the patches of that commit's ports; AV1 goes through the dav1d
# above, the same version vcpkg builds. These are the archives vcpkg downloads (its ports pin their
# SHA-512); the deps-<date> release republishes them with the ports, so the source matches the
# library in the app. CI and every development computer build libheif from this commit.
VCPKG_COMMIT=db20020a4860fff83f4345c0f67f24eba553b7d7
VCPKG_GIT=https://github.com/microsoft/vcpkg.git

LIBHEIF_VERSION=1.23.7
LIBHEIF_URL=https://github.com/strukturag/libheif/archive/refs/tags/v1.23.7.tar.gz
LIBHEIF_SHA256=90e389caad285ca4946461d56d1c115e56bcbb5141d9038050282af91064fbc7

LIBDE265_VERSION=1.1.3
LIBDE265_URL=https://github.com/strukturag/libde265/archive/refs/tags/v1.1.3.tar.gz
LIBDE265_SHA256=189baa08fd6d2dd34db099de411bd6b2e6bd5eb88e81236a3d0fa3826b9715c4
