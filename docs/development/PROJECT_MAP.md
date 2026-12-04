# Project Map

This page maps the current repository by ownership. Use it to decide where to
look before editing; use the linked Concepts and ADRs for the rules that govern
those locations.

## Source Layout

| Location | Owner | Contains | May depend on | Why it exists |
| --- | --- | --- | --- | --- |
| [`src/app/`](../../src/app/) | Application composition | Runtime bootstraps, dependency factories, surface components and surface-specific browser adapters | Feature root APIs, `platform`, `shared`, React and WXT/browser APIs | Connects concrete adapters to use cases and renders each extension surface; it must not own business rules |
| [`src/features/`](../../src/features/) | Business capabilities | Workflow, Session, Assets and Settings modules | A feature's inward layers, another feature's root API when necessary, and `shared` | Keeps business behavior organized by capability rather than framework or file type |
| [`src/platform/`](../../src/platform/) | Browser-independent platform boundaries and Chrome adapters | Alarms, runtime messaging and the composed IndexedDB database | `shared`, browser/storage libraries and WXT/browser APIs; never features or `app` | Isolates execution-environment mechanisms that are not owned by one feature |
| [`src/shared/`](../../src/shared/) | Minimal Shared Kernel and reusable UI | `AssetId` plus Button, Dialog, Field and Select primitives | Frameworks required by the shared primitive; never feature or `app` internals | Holds only code already shared across independent owners |
| [`src/styles/`](../../src/styles/) | Cross-surface visual system | Ordered `global.css` aggregator plus token, base, shared primitive, Focus, Workflow Studio, Side Panel shell, Focus responsive, Side Panel and late responsive ownership files | CSS only | Gives the three React documents one current visual language without per-entrypoint CSS splitting or cross-surface ownership |
| [`src/test/`](../../src/test/) | Vitest environment | jsdom matchers, fake IndexedDB and browser test doubles | Test libraries | Establishes shared test runtime behavior, not production behavior |

`src/assets/` does not currently exist. If it is introduced, it is reserved for
static resources bundled with the extension. It must not be confused with
[`src/features/assets/`](../../src/features/assets/), which owns the user's
reusable image and audio Asset records and behavior.

## Composition and Surface Owners

| Location | Owner | Contains | May depend on | Why it exists |
| --- | --- | --- | --- | --- |
| [`src/app/background/`](../../src/app/background/) | Background worker | `bootstrapBackground`, versioned starter-content installation, focus-action registration and the authoritative Session coordinator | Feature root APIs, platform adapters and WXT/browser APIs | Opens the database, completes seeding, then composes the non-React MV3 worker that owns active Session execution |
| [`src/app/focus/`](../../src/app/focus/) | Focus view | `FocusApp`, theme-neutral responsive shell, launcher/environment views, Studio overlay shell, audio behavior, guarded Space classifier/hook, focus-tab controller, bootstrap and dependency factory | Feature root APIs, shared Workflow Studio, platform APIs, shared UI and browser APIs | Composes idle/error and projected Session states over the filtered environment, keeps Focus-specific appearance and keyboard input local, and hosts lazy Studio without moving Session authority |
| [`src/app/options/`](../../src/app/options/) | Options page fallback | Thin `OptionsApp` and bootstrap | Shared Workflow Studio and browser/document APIs | Hosts the reusable Studio in Chrome's manifest options page as the system fallback |
| [`src/app/focus/focusDocumentTitle.ts`](../../src/app/focus/focusDocumentTitle.ts) and [`useFocusDocumentTitle.ts`](../../src/app/focus/useFocusDocumentTitle.ts) | Focus title presentation | Derive `timer · phase · Locusora` and update only changed title text | Session projection and authoritative countdown helpers | Own no Session state; idle and terminal states restore `Locusora focus` |
| [`src/app/workflow-studio/`](../../src/app/workflow-studio/) | Workflow Studio | `WorkflowStudio`, its dependency contract, concrete shared dependency factory, transactional unit-of-work adapters and component/composition tests | Feature root APIs, platform APIs, generic document preferences and Side Panel controller contracts, shared UI and React | Owns the reusable Workflows, Assets and Settings composition, local grouped-library/editor navigation, contextual Asset upload/catalog synchronization, plus host-independent data wiring and initial loading/error state |
| [`src/app/side-panel/`](../../src/app/side-panel/) | Side panel | `SidePanelApp`, themed single-column Workflow/Session shell, compact Session bar, bootstrap and dependency factory | Feature root APIs, platform APIs, shared UI and browser APIs | Composes narrow Workflow and Session access in Chrome's side panel while preserving document-theme and lifecycle ownership |
| [`src/app/session/`](../../src/app/session/) | Cross-surface Session client | `ChromeSessionClient` | Session and messaging public APIs plus an injected runtime transport | Gives React surfaces a validated client for background Session commands and projections |
| [`src/app/closeSidePanel.ts`](../../src/app/closeSidePanel.ts) | Side Panel browser integration | Side-panel open, close and state subscription helpers | WXT/browser APIs | Keeps Chrome lifecycle calls behind one injected application boundary |
| [`src/app/useSidePanelControl.ts`](../../src/app/useSidePanelControl.ts) | Cross-surface Side Panel presentation | Optimistic open/close state, single-flight toggle, lifecycle authority, recoverable error and cleanup | React and injected Side Panel functions | Gives Focus and Workflow Studio identical behavior without importing browser APIs into presentation |
| [`src/app/runWorkflowCatalogMutation.ts`](../../src/app/runWorkflowCatalogMutation.ts) | Workflow Studio catalog mutation composition | Success-only Workflow catalog invalidation wrapper | Workflow catalog event port | Ensures Workflow Studio mutations publish invalidation only after a successful commit in either host |
| [`src/app/seeds/`](../../src/app/seeds/) | Starter catalog composition | Typed immutable Asset and Workflow definitions, deterministic versioned IDs and packaged-file browser adapter | Starter-content, Assets and Workflow public types plus WXT/browser only in the loader | Maps the offline catalog into independent production content versions without owning persistence |
| [`src/app/databaseSchemas.ts`](../../src/app/databaseSchemas.ts) | Production database composition | One cumulative schema set and database factory | Feature-owned schema fragments and storage platform | Ensures background, Focus, Options and Side Panel all open global Dexie versions 1–5 identically |

Files in `src/app/` are composition code. Lower modules must not import them.
The shared Workflow Studio may use generic app-owned contracts but must not
import the Focus surface that can host it; the architecture suite enforces this
direction.

## Feature Shape

Each current feature exposes a root [`index.ts`](../../src/features/) and uses
only the layers it needs:

| Layer | Owns | May depend on | Must not own |
| --- | --- | --- | --- |
| `domain/` | Entities, value objects, invariants and Domain errors | Its feature's Domain modules and the minimal Shared Kernel | React, browser APIs, persistence or use-case orchestration |
| `application/` | Use cases, ports, package contracts and Application errors | Its feature's Domain layer and another feature's root API only when the contract requires it | Concrete adapters, React or browser APIs |
| `infrastructure/` | Repository implementations, records, mappers and feature-specific external adapters | Domain/Application contracts, platform mechanisms and implementation libraries | Business policy that belongs in Domain or Application |
| `presentation/` | React components, hooks, projections and UI state | The feature's Application/Domain API, React/Zustand and shared UI | Authoritative cross-context state or persistence details |
| `index.ts` | The feature's supported public API | Selected internal exports | Private implementation details that consumers do not need |

Consumers outside a feature import from its root, for example
`@/features/workflow`, not `@/features/workflow/domain/Workflow`.

## Starter-content Feature

[`src/features/starter-content/`](../../src/features/starter-content/) owns the
versioned Application orchestration, narrow file/registry/unit-of-work ports,
global Dexie version-5 marker fragment and atomic adapter spanning Assets,
Workflows and completion markers. Its Application layer has no browser or Dexie
dependency. Production version 1 contains only starter Assets; version 2
contains the three ordinary example Workflows and cannot be suppressed by the
completed version-1 marker.

## Workflow Feature

[`src/features/workflow/`](../../src/features/workflow/) owns the Workflow
aggregate and everything configured as part of it.

| Location | Owner | Contains | May depend on | Why it exists |
| --- | --- | --- | --- | --- |
| [`domain/`](../../src/features/workflow/domain/) | Workflow Domain | Quick/Detailed `Workflow`, deterministic Quick materialization, `Phase`, `Environment`, Reward Dice and validation | Domain modules and Shared Kernel `AssetId` | Protects configuration and executable projection invariants independently of UI and storage |
| [`application/convertQuickWorkflowUseCase.ts`](../../src/features/workflow/application/convertQuickWorkflowUseCase.ts) | Workflow Application | One-way Quick-to-Detailed materialization, optional collision-safe Quick copy and complete order calculation | Workflow Domain and repository/unit-of-work ports | Keeps mode changes out of ordinary update and computes the entire atomic mutation before writing |
| [`infrastructure/DexieWorkflowConversionUnitOfWork.ts`](../../src/features/workflow/infrastructure/DexieWorkflowConversionUnitOfWork.ts) | Workflow Infrastructure | Atomic Detailed replacement, optional Quick copy and full ordering | Dexie and Workflow record mapper | Rolls every write back together without changing table schema |
| [`application/`](../../src/features/workflow/application/) | Workflow use cases | Repository port; create, update, delete, duplicate, list and reorder use cases; Workflow package import/export contracts | Workflow Domain and Assets root API where package operations require Asset contracts | Coordinates changes to Workflows without choosing persistence or UI |
| [`infrastructure/`](../../src/features/workflow/infrastructure/) | Workflow persistence | IndexedDB records/mapping, Dexie repository and atomic Workflow-package unit of work | Workflow Application/Domain contracts, Assets public contracts and storage platform | Adapts Workflow and package operations to IndexedDB |
| [`presentation/`](../../src/features/workflow/presentation/) | Workflow UI | Library, editor, Reward Dice editor and catalog/editor hooks | Workflow public behavior, React and shared UI | Provides reusable Workflow screens and local draft/catalog state |
| [`index.ts`](../../src/features/workflow/index.ts) | Workflow public API | Supported Domain types/functions, use cases/ports/packages, Dexie adapters/schema fragments and the lightweight catalog hook | Workflow internals | Defines the default external boundary without loading Studio presentation |
| [`studio.ts`](../../src/features/workflow/studio.ts) | Lazy Workflow presentation API | Workflow library/editor, Reward editor and editor draft helpers | Workflow internals | Keeps Studio-only presentation outside the initial Focus graph |

`WorkflowLibrary` is the presentation of a collection of Workflows, not another
persisted Entity or a separate feature.

## Session Feature

[`src/features/session/`](../../src/features/session/) owns Session lifecycle,
timing rules and presentation projections. The background composition remains
the authority that executes those rules.

| Location | Owner | Contains | May depend on | Why it exists |
| --- | --- | --- | --- | --- |
| [`domain/`](../../src/features/session/domain/) | Session Domain | Session state variants, immutable Workflow snapshot, restoration, timing derivation and errors | Session Domain modules and Workflow root types | Models valid Session states without knowing Chrome, React or Dexie |
| [`application/`](../../src/features/session/application/) | Session use cases | Clock/repository ports; start, advance, pause, resume, restart, phase/reward skip, reward continuation, stop and active lookup | Session Domain and Workflow root types | Coordinates lifecycle changes through explicit ports |
| [`infrastructure/`](../../src/features/session/infrastructure/) | Session persistence | Session record, mapper, schema fragment and Dexie repository | Session Application/Domain and storage platform | Persists and restores Session state without leaking records inward |
| [`presentation/`](../../src/features/session/presentation/) | Session UI projection | Zustand store, message connection, projection parser, countdown/boundary helpers, shared skip/restart controls, active view and Reward dialog/cube | Session public behavior, Workflow root types, React/Zustand and shared UI | Mirrors authoritative background state and renders local interactions |
| [`index.ts`](../../src/features/session/index.ts) | Session public API | Supported Domain/Application contracts, Dexie adapter/schema and projection exports | Session internals | Keeps composition code out of internal feature paths |

## Assets Feature

[`src/features/assets/`](../../src/features/assets/) owns imported image and
audio Assets. It is a business feature, not a static-file directory.

| Location | Owner | Contains | May depend on | Why it exists |
| --- | --- | --- | --- | --- |
| [`domain/`](../../src/features/assets/domain/) | Asset Domain | Asset identity, kind, metadata construction and errors | Shared Kernel `AssetId` | Defines valid user-managed Assets independently of files and IndexedDB |
| [`application/`](../../src/features/assets/application/) | Asset use cases | Repository/reference ports and import, list and reference-aware delete use cases | Asset Domain | Coordinates Asset policy and lifecycle through ports |
| [`infrastructure/`](../../src/features/assets/infrastructure/) | Asset storage/browser adaptation | Asset record/schema, Dexie repository and browser object-URL service | Asset Application/Domain, storage platform and browser Blob/URL APIs | Stores Asset metadata/blobs and adapts blobs for presentation |
| [`presentation/`](../../src/features/assets/presentation/) | Asset UI | Asset library, picker and preview | Asset public behavior, React and shared UI | Reuses Asset selection and preview behavior across owning surfaces |
| [`index.ts`](../../src/features/assets/index.ts) | Assets public API | Supported contracts, use cases, Domain values and adapters/schema | Assets internals | Provides the default cross-feature boundary without loading Studio presentation |
| [`studio.ts`](../../src/features/assets/studio.ts) | Lazy Asset presentation API | Asset library, picker, dialogs and preview | Assets internals | Loads Asset management UI only for Studio and its Workflow editor |

## Settings Feature

[`src/features/settings/`](../../src/features/settings/) owns application-wide
preferences stored outside IndexedDB.

| Location | Owner | Contains | May depend on | Why it exists |
| --- | --- | --- | --- | --- |
| [`domain/`](../../src/features/settings/domain/) | Settings Domain | Theme, reduced motion, global Focus blur/brightness, audio channels, last-selected Workflow, defaults and validation | Domain-only modules | Defines valid preferences without storage or UI concerns |
| [`application/`](../../src/features/settings/application/) | Settings use cases | Repository port, get/update and package import/export | Settings Domain | Coordinates Settings and validates their external package envelope |
| [`infrastructure/`](../../src/features/settings/infrastructure/) | Settings persistence | `ChromeSettingsRepository` and injected storage-area contract | Settings Application/Domain and Chrome storage through an adapter | Stores the single Settings value under `chrome.storage.local` |
| [`presentation/`](../../src/features/settings/presentation/) | Settings UI | `SettingsPage` | Settings public behavior, React and shared UI | Edits preferences without exposing storage details |
| [`index.ts`](../../src/features/settings/index.ts) | Settings public API | Supported Domain, use-case, package, repository and adapter exports | Settings internals | Defines the default dependency surface without loading Studio presentation |
| [`studio.ts`](../../src/features/settings/studio.ts) | Lazy Settings presentation API | `SettingsPage` | Settings internals | Keeps the Settings screen in the Studio-loaded graph |

## Platform and Shared Modules

| Location | Owner | Contains | May depend on | Why it exists |
| --- | --- | --- | --- | --- |
| [`src/platform/alarms/`](../../src/platform/alarms/) | Alarm boundary | `AlarmScheduler` port and `ChromeAlarmScheduler` | WXT/browser APIs | Gives background Session coordination a replaceable deadline wake-up mechanism |
| [`src/platform/messaging/`](../../src/platform/messaging/) | Runtime communication | Message types, exact parsers, bus contract/Chrome adapter and Workflow catalog events | WXT/browser APIs | Defines typed communication between isolated extension contexts |
| [`src/platform/storage/`](../../src/platform/storage/) | Database composition | `LocusoraDatabase`, schema-fragment types and Dexie configuration | Dexie | Composes feature-owned schemas into the single local database |
| [`src/shared/domain/`](../../src/shared/domain/) | Minimal Shared Kernel | `AssetId` | No feature or platform module | Gives Workflow and Assets one identity contract without duplicating it |
| [`src/shared/ui/`](../../src/shared/ui/) | UI primitives | Button, Dialog, Field and Select components with local barrels/tests | React | Centralizes genuinely reused accessible primitives, not feature behavior |

## Files Outside `src`

| Location | Owner | Contains | Why it exists |
| --- | --- | --- | --- |
| [`entrypoints/`](../../entrypoints/) | WXT discovery boundary | Background entry and HTML/`main.tsx` pairs for focus, Options and side panel | Gives WXT physical extension documents that immediately delegate to `src/app/` |
| [`package.json`](../../package.json) and [`pnpm-lock.yaml`](../../pnpm-lock.yaml) | Package contract | Scripts, dependency versions and pinned package manager | Makes installs and verification reproducible |
| [`wxt.config.ts`](../../wxt.config.ts) | Extension configuration | Manifest metadata, permissions, side-panel setup and browser minimum | Produces development and production Chrome MV3 manifests |
| [`tsconfig.json`](../../tsconfig.json) | TypeScript configuration | Strict compiler options and aliases through WXT | Defines the compile-time contract |
| [`eslint.config.js`](../../eslint.config.js) | Static rules | Strict typed ESLint and import-boundary restrictions | Rejects invalid dependencies during development and CI |
| [`vitest.config.ts`](../../vitest.config.ts) and [`src/test/setup.ts`](../../src/test/setup.ts) | Unit/component test configuration | Node/jsdom projects and shared setup | Runs fast tests in the correct environment |
| [`playwright.config.ts`](../../playwright.config.ts) and [`tests/e2e/`](../../tests/e2e/) | Extension journey tests | Chromium fixture and assembled MVP journeys | Proves production extension pages and worker behavior together |
| [`assets/brand/source/`](../../assets/brand/source/) | Brand source | Growth Rings mark, lockups and Store promo SVGs | Keeps editable visual identity separate from generated exports |
| [`public/brand/`](../../public/brand/) | Extension identity resources | Manifest PNGs, favicon and public SVGs | Supplies stable files copied into every WXT build |
| [`assets/reward-dice/source/`](../../assets/reward-dice/source/) | Product-owner media source | Approved Reward Dice render and final-frame reference | Keeps reviewable source media outside the runtime bundle |
| [`public/video/`](../../public/video/) | Packaged Reward media | Optimized deterministic dice WebM and PNG fallback | Supplies offline runtime media copied into every WXT build; playback integration belongs to RW-006 |
| [`public/seed/`](../../public/seed/) | Packaged starter media | Five optimized WebP backgrounds and three seamless Ogg Opus ambient loops | Supplies offline files described by the data-only seed catalog; first-run persistence belongs to SEED-001 |
| [`store-assets/`](../../store-assets/) | Chrome Web Store artwork | Store icon, small promo tile and real extension screenshots | Keeps submission assets versioned and reviewable outside the runtime bundle |
| [`scripts/brand/`](../../scripts/brand/) | Brand toolchain | Deterministic export, screenshot capture and media verification | Reproduces every raster asset from approved sources and real extension states |
| [`tests/architecture/`](../../tests/architecture/) | Architecture verification | Source import scan | Provides a second executable check of dependency direction |
| [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) | Continuous integration | Repository verification pipeline | Applies the project checks outside a developer machine |
| [`docs/concepts/`](../concepts/) | Normative documentation | Product, Domain, architecture and engineering rules | Defines what implementation must satisfy |
| [`docs/adr/`](../adr/) | Decision history | Accepted architecture decisions and index | Records why stable choices were made |
| [`docs/product/BRAND_ASSETS.md`](../product/BRAND_ASSETS.md) | Brand provenance | Asset inventory, rights, export procedure and current Store evidence | Makes production artwork reproducible and attributable |
| [`docs/product/REWARD_DICE_MEDIA.md`](../product/REWARD_DICE_MEDIA.md) | Reward Dice media provenance | Source/runtime metadata, export procedure, hashes and overlay geometry | Keeps deterministic animation exports and the RW-006 alignment contract reproducible |
| [`docs/product/STARTER_MEDIA.md`](../product/STARTER_MEDIA.md) | Starter media provenance | Generated/licensed sources, transformations, metadata, hashes, safe zones and package budget | Keeps SEED-002 exports auditable without coupling them to first-run seeding |
| [`docs/product/STARTER_WORKFLOWS.md`](../product/STARTER_WORKFLOWS.md) | Starter Workflow catalog | Purpose and ordinary local-copy lifecycle of the three version-2 examples | Documents bounded onboarding copy without adding description fields to Workflow persistence |

Generated `.wxt/`, `.output/`, `coverage/`, `test-results/` and
`node_modules/` directories are not source owners. Do not edit or document their
contents as application architecture.

## Naming and Discovery

Filename casing follows the primary exported symbol:

- React components, Domain types and classes use PascalCase files, such as
  [`WorkflowEditor.tsx`](../../src/features/workflow/presentation/WorkflowEditor.tsx),
  [`QuickWorkflowEditor.tsx`](../../src/features/workflow/presentation/QuickWorkflowEditor.tsx),
  [`Workflow.ts`](../../src/features/workflow/domain/Workflow.ts) and
  [`ChromeSessionClient.ts`](../../src/app/session/ChromeSessionClient.ts).
- Function, hook and utility modules use camelCase files, such as
  [`createWorkflow.ts`](../../src/features/workflow/domain/createWorkflow.ts)
  and
  [`useQuickWorkflowEditor.ts`](../../src/features/workflow/presentation/useQuickWorkflowEditor.ts)
  and
  [`useWorkflowCatalog.ts`](../../src/features/workflow/presentation/useWorkflowCatalog.ts).
- Tests match the source name with `.test.ts` or `.test.tsx`; assembled journeys
  use `.spec.ts`.
- A feature's root `index.ts` is the first place to discover supported exports.

This convention implements the
[One Concept — One Name rule](../concepts/07_CODING_STANDARDS.md#one-concept--one-name)
and makes symbol search and file search converge.

## Normative Owners

- [Architecture](../concepts/03_ARCHITECTURE.md) defines dependency direction.
- [Folder Structure](../concepts/04_FOLDER_STRUCTURE.md) defines directory and
  public-API rules.
- [Coding Standards](../concepts/07_CODING_STANDARDS.md) defines naming.
- [ADR-0008](../adr/ADR-0008-browser-integration-boundaries.md) defines browser
  adapter placement.
- [ADR-0009](../adr/ADR-0009-minimal-shared-kernel.md) defines the Shared Kernel.
- [ADR-0010](../adr/ADR-0010-indexeddb-schema-composition.md) defines database
  schema composition.
