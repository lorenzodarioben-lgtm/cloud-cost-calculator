<div align="center">

# Cloud Cost Calculator

### Your AWS bill, drawn as the weather.

Every tower in this sky is a service, sized by what it costs you each month.<br>Stay under budget and the sky is clear. Go over, and it storms.

<a href="https://lorenzodarioben-lgtm.github.io/cloud-cost-calculator/"><img src="docs/media/showcase.webp" alt="A tour of the site: cloud towers rise around a price, the budget drops and a thunderstorm rolls in, then the camera flies into one service, through the forecast, and out into the night." width="100%"></a>

**[Open the live site](https://lorenzodarioben-lgtm.github.io/cloud-cost-calculator/)** &nbsp;·&nbsp; **[Watch the full film](https://lorenzodarioben-lgtm.github.io/cloud-cost-calculator/docs/media/showcase.mp4)** (1080p, 60 fps) &nbsp;·&nbsp; **[Run it yourself](#run-it-yourself)**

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
| Colour of a tower | Which service it is, the same in every chart and table |
| Weather | How much of the budget is used: fair, change, rain, stormy |
| Time of day | Your light or dark theme |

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
