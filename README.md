<div align="center">

# Cloud Cost Calculator

### Your AWS bill, drawn as the weather.

Every tower in this sky is a service, sized by what it costs you each month.<br>Stay under budget and the sky is clear. Go over, and it storms.

<a href="https://github.com/lorenzodarioben-lgtm/cloud-cost-calculator/actions/workflows/ci.yml"><img src="https://github.com/lorenzodarioben-lgtm/cloud-cost-calculator/actions/workflows/ci.yml/badge.svg" alt="Validation status"></a>
<a href="https://github.com/lorenzodarioben-lgtm/cloud-cost-calculator/actions/workflows/deploy-pages.yml"><img src="https://github.com/lorenzodarioben-lgtm/cloud-cost-calculator/actions/workflows/deploy-pages.yml/badge.svg" alt="Deployment status"></a>
<a href="CHANGELOG.md"><img src="https://img.shields.io/github/package-json/v/lorenzodarioben-lgtm/cloud-cost-calculator?style=flat&label=version&color=9887ef" alt="Version"></a>
<a href="test"><img src="https://img.shields.io/badge/tests-238%20passing-2ea44f?style=flat" alt="238 tests passing"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-338ced?style=flat" alt="MIT license"></a>
<br>
<img src="https://img.shields.io/badge/WebGL2-990000?style=flat&logo=webgl&logoColor=white" alt="WebGL2">
<img src="https://img.shields.io/badge/JavaScript-ES%20modules-f7df1e?style=flat&logo=javascript" alt="JavaScript ES modules">
<img src="https://img.shields.io/badge/HTML-e34f26?style=flat&logo=html5&logoColor=white" alt="HTML">
<img src="https://img.shields.io/badge/CSS-663399?style=flat&logo=css&logoColor=white" alt="CSS">
<img src="https://img.shields.io/badge/dependencies-0-00a888?style=flat" alt="Zero dependencies">
<img src="https://img.shields.io/badge/build%20step-none-00a888?style=flat" alt="No build step">
<img src="https://img.shields.io/badge/gzipped-120%20KB-00a888?style=flat" alt="120 KB gzipped">
<img src="https://img.shields.io/badge/works-offline-00a888?style=flat&logo=pwa&logoColor=white" alt="Works offline">

<a href="https://lorenzodarioben-lgtm.github.io/cloud-cost-calculator/"><img src="docs/media/showcase.webp" alt="A tour of the site: cloud towers rise around a price, the budget drops and a thunderstorm rolls in, then the camera flies into one service, through the forecast, and out into the night." width="100%"></a>

<a href="https://lorenzodarioben-lgtm.github.io/cloud-cost-calculator/"><img src="https://img.shields.io/badge/Open%20the%20live%20site-338ced?style=for-the-badge" alt="Open the live site"></a>
<a href="https://lorenzodarioben-lgtm.github.io/cloud-cost-calculator/docs/media/showcase.mp4"><img src="https://img.shields.io/badge/Watch%20the%20film-e24d8b?style=for-the-badge" alt="Watch the film, 1080p at 60 frames a second"></a>
<a href="#run-it-yourself"><img src="https://img.shields.io/badge/Run%20it%20yourself-00a888?style=for-the-badge" alt="Run it yourself"></a>

No framework. No libraries. No build step. Just HTML, CSS, JavaScript and WebGL2.

</div>

---

## Read the sky

| <img src="docs/media/clear.webp" alt="A clear blue sky with five coloured cloud towers around the price $787.37."> | <img src="docs/media/storm.webp" alt="The same towers under a dark storm, with rain and a lightning bolt behind the price."> |
| :---: | :---: |
| **Under budget.** Clear air and sunlight on the price. | **Over budget.** Cloud closes in, rain falls, lightning strikes. |
| <img src="docs/media/service.webp" alt="The camera close to one amber cloud tower beside the controls for the RDS database."> | <img src="docs/media/forecast.webp" alt="A twelve month forecast line crossing the budget under a reddening sky."> |
| **Click a tower** and the camera flies in to the controls for that service. | **Scrub the months** and watch the weather your plan is heading for. |

| In the sky | In your bill |
| --- | --- |
| Height of a tower | What that service costs per month |
| Colour of a tower | <img src="https://img.shields.io/badge/EC2-338ced?style=flat" alt="EC2"> <img src="https://img.shields.io/badge/EBS-e76624?style=flat" alt="EBS"> <img src="https://img.shields.io/badge/S3-00a888?style=flat" alt="S3"> <img src="https://img.shields.io/badge/RDS-d28e05?style=flat" alt="RDS"> <img src="https://img.shields.io/badge/Data%20transfer-e24d8b?style=flat" alt="Data transfer"> <img src="https://img.shields.io/badge/Other-0aac23?style=flat" alt="Other"> |
| Weather | How much of the budget is used: fair, change, rain, stormy |
| Time of day | Your light or dark theme |

### Pick your weather

The same $787 workload under four budgets. Each button opens the live site in that sky.

<a href="https://lorenzodarioben-lgtm.github.io/cloud-cost-calculator/?s=eyJ2ZXJzaW9uIjozLCJyZWdpb24iOiJ1cy1lYXN0LTEiLCJidWRnZXQiOjE1MDAsInBsYW5uaW5nIjp7Imhvcml6b25Nb250aHMiOjEyLCJtb250aGx5R3Jvd3RoUGVyY2VudCI6MCwiY29udGluZ2VuY3lQZXJjZW50IjowLCJyYXRlVmFyaWFuY2VQZXJjZW50IjowfSwib3B0aW1pemF0aW9uIjp7ImVjMkNvdmVyYWdlUGVyY2VudCI6MCwiZWMyRGlzY291bnRQZXJjZW50IjowLCJyZHNDb3ZlcmFnZVBlcmNlbnQiOjAsInJkc0Rpc2NvdW50UGVyY2VudCI6MH0sIm1ldGFkYXRhIjp7Im93bmVyIjoiIiwiY29zdENlbnRlciI6IiIsIm5vdGVzIjoiIn0sInNlcnZpY2VzIjp7ImVjMiI6eyJlbmFibGVkIjp0cnVlLCJpbnN0YW5jZVR5cGUiOiJ0My5sYXJnZSIsInF1YW50aXR5IjozLCJob3VycyI6NzMwLCJyYXRlIjowLjA4MzJ9LCJlYnMiOnsiZW5hYmxlZCI6dHJ1ZSwidm9sdW1lVHlwZSI6ImdwMyIsInZvbHVtZXMiOjQsInNpemVHYiI6MjAwLCJyYXRlIjowLjA4fSwiczMiOnsiZW5hYmxlZCI6dHJ1ZSwic3RvcmFnZUNsYXNzIjoic3RhbmRhcmQiLCJzdG9yYWdlR2IiOjIwMDAsInJhdGUiOjAuMDIzLCJyZXF1ZXN0cyI6MjAwMDAwMDAsInJlcXVlc3RSYXRlIjowLjAwMDR9LCJyZHMiOnsiZW5hYmxlZCI6dHJ1ZSwiZW5naW5lIjoicG9zdGdyZXMiLCJpbnN0YW5jZUNsYXNzIjoiZGIubTUubGFyZ2UiLCJxdWFudGl0eSI6MiwiaG91cnMiOjczMCwiaW5zdGFuY2VSYXRlIjowLjE3MSwic3RvcmFnZUdiIjo1MDAsInN0b3JhZ2VSYXRlIjowLjExNX0sImRhdGFUcmFuc2ZlciI6eyJlbmFibGVkIjp0cnVlLCJvdXRib3VuZEdiIjoyMDAwLCJyYXRlIjowLjA5fSwiYWRkaXRpb25hbCI6eyJlbmFibGVkIjpmYWxzZSwibGFiZWwiOiJPdGhlciBBV1Mgc2VydmljZXMiLCJtb250aGx5Q29zdCI6MH19fQ"><img src="https://img.shields.io/badge/Fair-%241%2C500%20budget-d9982b?style=for-the-badge" alt="Fair: open the site with a $1500 budget"></a>
<a href="https://lorenzodarioben-lgtm.github.io/cloud-cost-calculator/?s=eyJ2ZXJzaW9uIjozLCJyZWdpb24iOiJ1cy1lYXN0LTEiLCJidWRnZXQiOjk1MCwicGxhbm5pbmciOnsiaG9yaXpvbk1vbnRocyI6MTIsIm1vbnRobHlHcm93dGhQZXJjZW50IjowLCJjb250aW5nZW5jeVBlcmNlbnQiOjAsInJhdGVWYXJpYW5jZVBlcmNlbnQiOjB9LCJvcHRpbWl6YXRpb24iOnsiZWMyQ292ZXJhZ2VQZXJjZW50IjowLCJlYzJEaXNjb3VudFBlcmNlbnQiOjAsInJkc0NvdmVyYWdlUGVyY2VudCI6MCwicmRzRGlzY291bnRQZXJjZW50IjowfSwibWV0YWRhdGEiOnsib3duZXIiOiIiLCJjb3N0Q2VudGVyIjoiIiwibm90ZXMiOiIifSwic2VydmljZXMiOnsiZWMyIjp7ImVuYWJsZWQiOnRydWUsImluc3RhbmNlVHlwZSI6InQzLmxhcmdlIiwicXVhbnRpdHkiOjMsImhvdXJzIjo3MzAsInJhdGUiOjAuMDgzMn0sImVicyI6eyJlbmFibGVkIjp0cnVlLCJ2b2x1bWVUeXBlIjoiZ3AzIiwidm9sdW1lcyI6NCwic2l6ZUdiIjoyMDAsInJhdGUiOjAuMDh9LCJzMyI6eyJlbmFibGVkIjp0cnVlLCJzdG9yYWdlQ2xhc3MiOiJzdGFuZGFyZCIsInN0b3JhZ2VHYiI6MjAwMCwicmF0ZSI6MC4wMjMsInJlcXVlc3RzIjoyMDAwMDAwMCwicmVxdWVzdFJhdGUiOjAuMDAwNH0sInJkcyI6eyJlbmFibGVkIjp0cnVlLCJlbmdpbmUiOiJwb3N0Z3JlcyIsImluc3RhbmNlQ2xhc3MiOiJkYi5tNS5sYXJnZSIsInF1YW50aXR5IjoyLCJob3VycyI6NzMwLCJpbnN0YW5jZVJhdGUiOjAuMTcxLCJzdG9yYWdlR2IiOjUwMCwic3RvcmFnZVJhdGUiOjAuMTE1fSwiZGF0YVRyYW5zZmVyIjp7ImVuYWJsZWQiOnRydWUsIm91dGJvdW5kR2IiOjIwMDAsInJhdGUiOjAuMDl9LCJhZGRpdGlvbmFsIjp7ImVuYWJsZWQiOmZhbHNlLCJsYWJlbCI6Ik90aGVyIEFXUyBzZXJ2aWNlcyIsIm1vbnRobHlDb3N0IjowfX19"><img src="https://img.shields.io/badge/Change-%24950%20budget-e76624?style=for-the-badge" alt="Change: open the site with a $950 budget"></a>
<a href="https://lorenzodarioben-lgtm.github.io/cloud-cost-calculator/?s=eyJ2ZXJzaW9uIjozLCJyZWdpb24iOiJ1cy1lYXN0LTEiLCJidWRnZXQiOjgzMCwicGxhbm5pbmciOnsiaG9yaXpvbk1vbnRocyI6MTIsIm1vbnRobHlHcm93dGhQZXJjZW50IjowLCJjb250aW5nZW5jeVBlcmNlbnQiOjAsInJhdGVWYXJpYW5jZVBlcmNlbnQiOjB9LCJvcHRpbWl6YXRpb24iOnsiZWMyQ292ZXJhZ2VQZXJjZW50IjowLCJlYzJEaXNjb3VudFBlcmNlbnQiOjAsInJkc0NvdmVyYWdlUGVyY2VudCI6MCwicmRzRGlzY291bnRQZXJjZW50IjowfSwibWV0YWRhdGEiOnsib3duZXIiOiIiLCJjb3N0Q2VudGVyIjoiIiwibm90ZXMiOiIifSwic2VydmljZXMiOnsiZWMyIjp7ImVuYWJsZWQiOnRydWUsImluc3RhbmNlVHlwZSI6InQzLmxhcmdlIiwicXVhbnRpdHkiOjMsImhvdXJzIjo3MzAsInJhdGUiOjAuMDgzMn0sImVicyI6eyJlbmFibGVkIjp0cnVlLCJ2b2x1bWVUeXBlIjoiZ3AzIiwidm9sdW1lcyI6NCwic2l6ZUdiIjoyMDAsInJhdGUiOjAuMDh9LCJzMyI6eyJlbmFibGVkIjp0cnVlLCJzdG9yYWdlQ2xhc3MiOiJzdGFuZGFyZCIsInN0b3JhZ2VHYiI6MjAwMCwicmF0ZSI6MC4wMjMsInJlcXVlc3RzIjoyMDAwMDAwMCwicmVxdWVzdFJhdGUiOjAuMDAwNH0sInJkcyI6eyJlbmFibGVkIjp0cnVlLCJlbmdpbmUiOiJwb3N0Z3JlcyIsImluc3RhbmNlQ2xhc3MiOiJkYi5tNS5sYXJnZSIsInF1YW50aXR5IjoyLCJob3VycyI6NzMwLCJpbnN0YW5jZVJhdGUiOjAuMTcxLCJzdG9yYWdlR2IiOjUwMCwic3RvcmFnZVJhdGUiOjAuMTE1fSwiZGF0YVRyYW5zZmVyIjp7ImVuYWJsZWQiOnRydWUsIm91dGJvdW5kR2IiOjIwMDAsInJhdGUiOjAuMDl9LCJhZGRpdGlvbmFsIjp7ImVuYWJsZWQiOmZhbHNlLCJsYWJlbCI6Ik90aGVyIEFXUyBzZXJ2aWNlcyIsIm1vbnRobHlDb3N0IjowfX19"><img src="https://img.shields.io/badge/Rain-%24830%20budget-5b7c99?style=for-the-badge" alt="Rain: open the site with a $830 budget"></a>
<a href="https://lorenzodarioben-lgtm.github.io/cloud-cost-calculator/?s=eyJ2ZXJzaW9uIjozLCJyZWdpb24iOiJ1cy1lYXN0LTEiLCJidWRnZXQiOjUwMCwicGxhbm5pbmciOnsiaG9yaXpvbk1vbnRocyI6MTIsIm1vbnRobHlHcm93dGhQZXJjZW50IjowLCJjb250aW5nZW5jeVBlcmNlbnQiOjAsInJhdGVWYXJpYW5jZVBlcmNlbnQiOjB9LCJvcHRpbWl6YXRpb24iOnsiZWMyQ292ZXJhZ2VQZXJjZW50IjowLCJlYzJEaXNjb3VudFBlcmNlbnQiOjAsInJkc0NvdmVyYWdlUGVyY2VudCI6MCwicmRzRGlzY291bnRQZXJjZW50IjowfSwibWV0YWRhdGEiOnsib3duZXIiOiIiLCJjb3N0Q2VudGVyIjoiIiwibm90ZXMiOiIifSwic2VydmljZXMiOnsiZWMyIjp7ImVuYWJsZWQiOnRydWUsImluc3RhbmNlVHlwZSI6InQzLmxhcmdlIiwicXVhbnRpdHkiOjMsImhvdXJzIjo3MzAsInJhdGUiOjAuMDgzMn0sImVicyI6eyJlbmFibGVkIjp0cnVlLCJ2b2x1bWVUeXBlIjoiZ3AzIiwidm9sdW1lcyI6NCwic2l6ZUdiIjoyMDAsInJhdGUiOjAuMDh9LCJzMyI6eyJlbmFibGVkIjp0cnVlLCJzdG9yYWdlQ2xhc3MiOiJzdGFuZGFyZCIsInN0b3JhZ2VHYiI6MjAwMCwicmF0ZSI6MC4wMjMsInJlcXVlc3RzIjoyMDAwMDAwMCwicmVxdWVzdFJhdGUiOjAuMDAwNH0sInJkcyI6eyJlbmFibGVkIjp0cnVlLCJlbmdpbmUiOiJwb3N0Z3JlcyIsImluc3RhbmNlQ2xhc3MiOiJkYi5tNS5sYXJnZSIsInF1YW50aXR5IjoyLCJob3VycyI6NzMwLCJpbnN0YW5jZVJhdGUiOjAuMTcxLCJzdG9yYWdlR2IiOjUwMCwic3RvcmFnZVJhdGUiOjAuMTE1fSwiZGF0YVRyYW5zZmVyIjp7ImVuYWJsZWQiOnRydWUsIm91dGJvdW5kR2IiOjIwMDAsInJhdGUiOjAuMDl9LCJhZGRpdGlvbmFsIjp7ImVuYWJsZWQiOmZhbHNlLCJsYWJlbCI6Ik90aGVyIEFXUyBzZXJ2aWNlcyIsIm1vbnRobHlDb3N0IjowfX19"><img src="https://img.shields.io/badge/Storm-%24500%20budget-3d3a5c?style=for-the-badge" alt="Storm: open the site with a $500 budget"></a>

The weather is never the only signal. The same facts are always there as text,
numbers and tables, and the site works fully without WebGL2 or with reduced
motion switched on.

## What it does

**Estimate.** EC2, EBS, S3, RDS, outbound data transfer, and an allowance for
everything else. Four regions, four ready-made workloads, and every rate can be edited.

**Plan.** A forecast of 1 to 60 months with growth, contingency, rate
sensitivity and commitment what-ifs. It names the month you cross the budget and
what it would take to stay under it.

**Compare.** Save named plans, set a baseline, and see the difference per
service, per month and per year.

**Share.** A link that carries the whole workload, JSON and CSV exports, a
review brief to paste, and a report that prints cleanly. Your workload stays in
your browser: there is no backend and no account.

> [!NOTE]
> Every rate is a curated sample for learning and portfolio use. Rates are not
> fetched live and are not an official AWS quote.
> See [the assumptions](docs/pricing-assumptions.md).

## How the sky is made

The landscape is one full-screen WebGL2 scene, written by hand.

```mermaid
flowchart LR
  W[Workload] --> E[Estimate]
  E -->|cost per service| C[Cloud towers]
  E -->|price| P[Price as solid type]
  E -->|budget used| S[Weather and light]
  C --> R[Raymarched scene]
  P --> R
  S --> R
  R -->|blended over several frames| F[The sky you see]
```

- **Real volume.** The clouds are raymarched through a 3D density texture that
  is rebuilt as costs change, so towers swell and shrink instead of switching.
- **The price is in the scene.** Its glyphs become distance fields in a worker,
  so clouds drift in front of the digits and lightning lights them.
- **One camera.** Scrolling flies it between a fixed pose per section.
- **Steady frames.** The scene learns the screen's refresh rate, adapts its own
  resolution, and stops drawing clouds wherever they are hidden.
- **Quick returns.** A service worker keeps each release on the device, so
  repeat visits start from there and work offline.

The whole site is about 120 KB of gzipped code, fonts aside. More in
[docs/architecture.md](docs/architecture.md).

## Run it yourself

There is nothing to install. It uses ES modules, so it has to be served:

```bash
git clone https://github.com/lorenzodarioben-lgtm/cloud-cost-calculator.git
cd cloud-cost-calculator
npm start        # http://localhost:8000
```

```bash
npm run validate # syntax, static quality checks and the full test suite
npm run stamp    # after changing site files: marks a new release for the offline cache
```

More than 230 tests cover the calculations, forecasts, storage, sharing, and the scene's
own maths. CI runs them on Node 20, 22 and 24.

## Under the hood

<details>
<summary><b>Service models</b></summary>
<br>

| Service | Model | Notes |
| --- | --- | --- |
| EC2 | `quantity × hours × hourly rate` | Linux/Unix on-demand sample rates |
| EBS | `volumes × GB × GB-month rate` | gp3/gp2/io2/st1/sc1 sample rates |
| S3 | `GB × GB-month rate` + `requests/1000 × request rate` | one blended request rate |
| RDS | `quantity × hours × instance rate` + `GB × storage rate` | licensing/backups/Multi-AZ excluded |
| Data transfer | `outbound GB × per-GB rate` | flat sample; real egress is tiered |

Full model and every exclusion: [docs/pricing-assumptions.md](docs/pricing-assumptions.md).

</details>

<details>
<summary><b>How the numbers are calculated</b></summary>
<br>

Every service turns its slice of the workload into one or more line items; the
engine sums the enabled services into a monthly total.

```text
gross modeled cost    = sum of enabled service subtotals
commitment saving     = eligible gross cost x coverage x covered-cost discount
net modeled cost      = gross modeled cost - commitment saving
contingency           = net modeled cost x contingency percentage
monthly total         = net modeled cost + contingency
annual total          = monthly total x 12
budget used %         = monthly total / budget x 100   (null when no budget)
remaining             = budget - monthly total
overage               = max(0, monthly total - budget)
month n forecast      = monthly total x (1 + monthly cost change)^(n - 1)
low/high rate case    = monthly total x (1 -/+ rate variance)
```

Budget health thresholds (percent of budget used): `healthy < 75 <= watch < 90
<= risk <= 100 < over`.

Example (defaults, EC2 + EBS, us-east-1):

```text
EC2:     730 × 0.0104 = 7.592
EBS:      30 × 0.08   = 2.400
Total:   9.992 ≈ $9.99 / month  (healthy against a $15 budget)
```

</details>

<details>
<summary><b>Project structure</b></summary>
<br>

The calculation layer is pure and never touches the page. The page layer only
reads inputs and draws results.

```text
index.html              markup and landmarks
sw.js                   offline copy of each release
src/
  app.js                connects the page to the calculations
  calculator.js         the estimate and budget classification
  pricing.js            sample rates by region
  state.js, validation.js              workload shape, limits, presets
  forecast.js, budget-milestones.js    months ahead and budget crossings
  commitments.js, risk.js, savings.js  what-ifs, sensitivity, reductions
  allocation.js, recommendations.js    cost shares and advice
  readiness.js, rate-audit.js          review checks
  scenarios.js, compare.js             saved plans and differences
  export.js, share.js                  files and links
  styles.css            the design system
  scene/                the sky: cloud shapes, palettes, shaders, renderer
  ui/                   sliders, barometer, forecast chart, labels, postcards
scripts/                local server, checks, release stamp
test/                   the test suite
examples/               sample scenarios to import
docs/                   assumptions, architecture, accessibility, checklist
```

</details>

<details>
<summary><b>Limits and exclusions</b></summary>
<br>

- Sample rates only; not live and not an official AWS quote.
- Simplified models: RDS excludes backups, snapshots, Multi-AZ, provisioned
  I/O, and commercial-engine licensing; data transfer is a flat per-GB sample
  rather than tiered; free tier and taxes are not modelled. Commitment inputs are
  user-entered blended what-ifs, not AWS eligibility checks, recommendations, or quotes.
- Per-region rates are the us-east-1 reference scaled by a transparent factor,
  not independently sourced per region.
- The optional other-services allowance is a manual planning placeholder, not a
  rate catalogue or a quote for unmodelled AWS products.
- Forecasts and low/high sensitivity cases compound user-supplied planning
  assumptions; they are not AWS price predictions. A contingency reserve is an
  explicit planning buffer, not a quoted service charge.

</details>

## More

[Architecture](docs/architecture.md) &nbsp;·&nbsp;
[Case study](docs/case-study.md) &nbsp;·&nbsp;
[Accessibility](docs/accessibility.md) &nbsp;·&nbsp;
[Pricing assumptions](docs/pricing-assumptions.md) &nbsp;·&nbsp;
[Deployment](docs/deployment-notes.md) &nbsp;·&nbsp;
[Changelog](CHANGELOG.md)

MIT licensed. See [LICENSE](LICENSE).
