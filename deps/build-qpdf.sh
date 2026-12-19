#!/usr/bin/env bash
# Builds qpdf for the target of this computer, from the archives fetch-sources.sh verified: zlib
# and libjpeg-turbo first, statically, then the qpdf program with its own native crypto (no
# OpenSSL or GnuTLS to ship). Writes qpdf-<target>[.exe] to the output folder.
#
#   bash deps/build-qpdf.sh <target> <sources folder> <output folder>

. "$(dirname "${BASH_SOURCE[0]}")/common.sh"

setup_build "$1" "$2" "$3"

zlib=$(unpack "zlib-$ZLIB_VERSION.tar.xz" "$ZLIB_SHA256" "zlib-$ZLIB_VERSION")
build_cmake "$zlib" -DZLIB_BUILD_SHARED=OFF -DZLIB_BUILD_TESTING=OFF

jpeg=$(unpack "libjpeg-turbo-$LIBJPEG_TURBO_VERSION.tar.gz" "$LIBJPEG_TURBO_SHA256" \
  "libjpeg-turbo-$LIBJPEG_TURBO_VERSION")
build_cmake "$jpeg" -DENABLE_SHARED=OFF -DENABLE_STATIC=ON -DWITH_TURBOJPEG=OFF \
  -DWITH_TOOLS=OFF -DWITH_TESTS=OFF

# The C++ runtime is linked in too on Linux, so the program runs on every supported distribution.
case "$TARGET" in
  *-linux-*) EXTRA_LDFLAGS="-static-libstdc++ -static-libgcc" ;;
esac

qpdf=$(unpack "qpdf-$QPDF_VERSION.tar.gz" "$QPDF_SHA256" "qpdf-$QPDF_VERSION")
cmake -S "$qpdf" -B "$qpdf/build" -G Ninja -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_PREFIX_PATH="$PREFIX" -DCMAKE_EXE_LINKER_FLAGS="$EXTRA_LDFLAGS" \
  -DBUILD_SHARED_LIBS=OFF -DBUILD_STATIC_LIBS=ON -DBUILD_DOC=OFF -DINSTALL_EXAMPLES=OFF \
  -DSTATIC_JPEG=ON -DUSE_IMPLICIT_CRYPTO=OFF -DREQUIRE_CRYPTO_NATIVE=ON
cmake --build "$qpdf/build" --target qpdf --parallel "$JOBS"

binary="$OUT/qpdf-$TARGET$EXE"
cp "$qpdf/build/qpdf/qpdf$EXE" "$binary"
strip "$binary"
"$binary" --version
echo "Built $binary"
