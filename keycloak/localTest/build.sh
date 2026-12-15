if [ ! -f $file ../docker/assets/password-blacklists/blacklist.txt ]; then
  echo Merging password blacklists
  sort -u ../password-blacklists/*.txt >../docker/assets/password-blacklists/blacklist.txt
fi
VERSION=${1:-26.3.5}

#cp ../../keycloak-theme/demonstrator-theme/target/demonstrator-theme-999.0.0-SNAPSHOT.jar ../docker/assets/providers/
#docker buildx build --platform=linux/arm64,linux/amd64 --build-arg KC_VERSION=${VERSION} --tag demonstrator-kc --tag docker.first8.nl/ctn/keycloak:${VERSION}  ../docker
docker build --build-arg KC_VERSION=${VERSION} --tag demonstrator-kc --tag docker.first8.nl/ctn/keycloak:${VERSION}  ../docker

#docker buildx imagetools create --tag docker.first8.nl/ctn/keycloak:${VERSION}  demonstrator-kc
#docker buildx imagetools create --tag ctn001otaaksacr.azurecr.io/keycloak/keycloak:0.2.2  demonstrator-kc
