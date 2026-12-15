# bdi-demonstrator
BDI Demonstrator Components

## Building

The application builds on one published BDI version: `bdi.version` in [`.mvn/maven.config`](.mvn/maven.config), the
version of BDI Core and BDI Marketplace alike. Maven reads their artifacts, and the portals and the Keycloak theme BDI
Core's `@basic-data-infrastructure/*` packages, from GitHub Packages. Their `package.json` files repeat the version, and
a test fails when one differs. To move to another BDI version, change all four and update the lockfiles: `npm install`
in each portal's `src/main/webui`, `yarn install --registry https://registry.npmjs.org` in `keycloak-theme`.

Maven asks the GitHub Packages repository only for group `org.bdinetwork` (`.mvn/rrf/groupId-github.txt`); every other
artifact comes from Maven Central alone.

GitHub Packages asks for a token even for public packages. Create a **classic** personal access token with the
`read:packages` scope (GitHub Packages takes no fine-grained token), then:

- for Maven, add a server with id `github` to `~/.m2/settings.xml`:

  ```xml
  <settings>
    <servers>
      <server>
        <id>github</id>
        <username>YOUR_GITHUB_USER</username>
        <password>YOUR_TOKEN</password>
      </server>
    </servers>
  </settings>
  ```

- for npm, export it as `NODE_AUTH_TOKEN`, which the portals' `.npmrc` reads: `export NODE_AUTH_TOKEN=YOUR_TOKEN`.

Then:

```sh
git clone https://github.com/Basic-Data-Infrastructure/bdi-demonstrator.git
cd bdi-demonstrator && ./mvnw verify
```

### Building against a local BDI Core

For a change that spans BDI Core and this application, build against local checkouts instead. Install both libraries
at their default version, `1.0.0-SNAPSHOT`, and name that version for this build:

```sh
git clone https://github.com/Basic-Data-Infrastructure/bdi-core.git
git clone https://github.com/Basic-Data-Infrastructure/bdi-marketplace.git
(cd bdi-core && ./mvnw -DskipTests install)
(cd bdi-marketplace && ./mvnw -DskipTests install)
cd bdi-demonstrator && ./mvnw verify -Dbdi.version=1.0.0-SNAPSHOT
```

A Maven build installs the portals' packages from GitHub Packages again (`npm ci`). To work on a portal against BDI
Core's portal source, link it in that portal's `src/main/webui` and run vite or vitest there, for example:

```sh
npm install --no-save ../../../../../bdi-core/portal-shared ../../../../../bdi-core/portal-admin
npx vitest run
```

When the change is done, BDI Core merges first and publishes a candidate. This application then moves to that
candidate (TDR-CORE-0116).

The integration tests start PostgreSQL and Keycloak in Docker; `-DskipITs` leaves them out.

Earlier history of this code lives in a private repository.
