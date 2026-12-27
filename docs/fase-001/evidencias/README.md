# Evidence index and verification method

All artifacts are local diagnostic documentation. Paths and environment variable names are retained; secret values and contact contents are not copied. This folder is not an approved public distribution manifest.

## Initial snapshot

- [baseline-files.json](baseline-files.json): SHA-256, bytes and relative path for all 3,505 initial files; directory/Git/symlink observations and capture timestamp.
- [files.csv](files.csv): same file catalog for review/filtering.
- [application-counts.json](application-counts.json): bytes/counts by source tree. Its broad test/migration filename heuristics include support files and differ from explicit test counts.
- [local-documentation.json](local-documentation.json): initial Markdown paths/sizes.
- [special-files.json](special-files.json): source locations for deployment, dependency, script, test, migration and license-related files.
- [verification.json](verification.json): final SHA-256 and addition/location/preservation checks, link checks and runtime limitations.

## Official source provenance

- [official-source.json](official-source.json): repository/ref and all 22 blob IDs, matched to enumerated source.
- [official-snapshot-verification.json](official-snapshot-verification.json): independently calculated Git blob SHA-1 for all downloaded originals.
- [../original-oficial/README.md](../original-oficial/README.md): original README; complete original docs below it.
- [official-documentation.diff](official-documentation.diff): original-to-active documentation changes; .gitignore intentionally not installed.

The immutable official commit is f3cfd695372854639c037abea214e86ec0e13ca2. Its commit tree object is recorded in official-source.json. Application source commits are unknown: no Git metadata was found and git rev-parse confirms this is not a checkout.

## Dependencies, services and schema

- [package-manifests.json](package-manifests.json): 24 package manifests with scripts, runtime engines, workspace/package manager and versions.
- [direct-dependencies.json](direct-dependencies.json): 283 declared requirement entries, including Python direct/locked declarations and package sections.
- [resolved-dependencies.json](resolved-dependencies.json): 2,406 resolved occurrences extracted across npm, pnpm and Python locks. Not a count of unique packages.
- [lockfile-key-versions.json](lockfile-key-versions.json): selected npm lock versions used in the report.
- [duplicate-dependencies.json](duplicate-dependencies.json): 28 repeated direct-dependency names across applications.
- [compose-services.json](compose-services.json): 59 service definition entries across base files, overlays, stacks and test/CI fixtures. These are alternatives/overrides as well as runtime services, not 59 containers to start.
- [dockerfile-directives.json](dockerfile-directives.json): runtime/base image, port/user/start directives for nine Dockerfiles, including alternative sandbox target.
- [schema-reference-locations.json](schema-reference-locations.json): 371 static CREATE/ALTER/index references, including inline schema and SQL migration locations.
- [routes.json](routes.json): common literal route declarations; not full OpenAPI or all Next filesystem routes.
- [test-files.json](test-files.json): explicit recognized test filenames; 894 files across five trees, no execution.

The Compose extraction is a text-navigation aid: it does not expand YAML anchors, merge overlays, interpolate .env, validate resources or execute Docker. The service matrix manually accounts for Madison anchors and current per-app stack semantics. No Compose parser with environment expansion was invoked.

The dependency extraction reads declared manifests/locks, without registry queries, installation, lifecycle scripts or imports of application modules. It does not provide a live vulnerability or license/SBOM certification. Python requirements.in and the generated requirements.txt may repeat a requirement intentionally.

## Configuration names and KLEAD impact

- [environment-names.csv](environment-names.csv), [environment-references.json](environment-references.json): broad names/references, including docs/tests.
- [runtime-environment-names.csv](runtime-environment-names.csv), [runtime-environment-references.json](runtime-environment-references.json): excludes common test/docs/examples; includes runtime/config/schema/installer declarations. Required vs optional must be determined per deployment.
- [../environment-catalog.md](../environment-catalog.md): distinct names grouped by application. No values.
- [klead-reference-locations.json](klead-reference-locations.json): all keyword-matched lines.
- [klead-impact-candidates.json](klead-impact-candidates.json): 56 candidate files with semantic categories/reference lines. A candidate is not automatically an edit/removal target.
- [sensitive-candidate-locations.json](sensitive-candidate-locations.json): heuristic matches by location/type only. Fixtures and code examples may match; no active credential assertion.

## What was and was not verified

Verified: file existence, byte identities, declared/locked package versions, literal ports/images/config names, source-level call paths, complete official-doc coverage, document links and source preservation.

Not verified: app source commit/branch/dirty status, full Git history, registry availability, installed build compatibility, runtime tests, external accounts/scopes/costs, production security, live call/DM/lead delivery, load/capacity, backups/restores, legal redistribution clearance or clean-server installation.

No initial source file was edited, moved or deleted. No installed dependency, app process, container, network-account login, migration, Git staging/commit or publication was needed for these checks.
