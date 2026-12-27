# syntax=docker/dockerfile:1
# Upstream CE is source-only; avoid relying on removed public binary images.
# Unmodified upstream source pinned by commit and archive checksum.
FROM golang:1.26-alpine AS build
RUN apk add --no-cache ca-certificates
ADD --checksum=sha256:71794c2df26aad0cc99e8421c58b7aa2dd55969f979b0e7d1e931042e9fabcd6 https://codeload.github.com/minio/minio/tar.gz/7aac2a2c5b7c882e68c1ce017d8256be2feea27f /tmp/minio.tar.gz
WORKDIR /src
RUN tar -xzf /tmp/minio.tar.gz --strip-components=1 && rm /tmp/minio.tar.gz
ENV CGO_ENABLED=0 GOMAXPROCS=2
RUN go build -p 2 -trimpath -ldflags="-s -w" -o /out/minio .

FROM alpine:3.23
RUN apk add --no-cache ca-certificates tzdata && mkdir -p /data /usr/share/licenses/minio
COPY --from=build /out/minio /usr/local/bin/minio
COPY --from=build /src/LICENSE /src/NOTICE /usr/share/licenses/minio/
LABEL org.opencontainers.image.source="https://github.com/minio/minio" \
      org.opencontainers.image.revision="7aac2a2c5b7c882e68c1ce017d8256be2feea27f" \
      org.opencontainers.image.licenses="AGPL-3.0-only"
EXPOSE 9000 9001
ENTRYPOINT ["minio"]
CMD ["server", "/data", "--console-address", ":9001"]
