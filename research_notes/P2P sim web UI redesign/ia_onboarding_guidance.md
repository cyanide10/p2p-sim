# UX guidance for making a complex technical/scientific web app approachable (IA, task navigation, onboarding, plain language, results, demos, status)

Scope: evidence-based principles and techniques for redesigning the p2p-sim web GUI. That GUI is currently organised by tool, uses jargon and Greek symbols, and has no home page or run history. It must serve expert student developers and non-expert examiners and demo audiences. Each source's date is given. Some core NN/g pieces are older than the preferred 2018–2026 window (1993/2014, 2006, 2014). They are still NN/g's canonical references and are flagged where used.

## Q1. Task-based vs tool-based navigation; hub-and-spoke vs sidebar; defining "home" for a run-centred app

### Takeaway
Organise the information architecture around how users think about their goals, not around how the code is built. Find that structure with card sorting and check it with tree testing. Hub-and-spoke suits discrete, sequential tasks but is weak for tools where users hold several contexts at once. That argues for a persistent nav with a run-centred home, or a hybrid with direct cross-links. I found no NN/g article that directly argues task-based over feature-based navigation, so that recommendation is an inference from adjacent mental-model guidance.

### Cited Findings
- Card sorting shows how users naturally categorise information, and that "can help with creating a product's information architecture (IA) that matches users' mental models". Card labels should be neutral to prevent keyword matching. — [NN/g Information Architecture topic listing](https://www.nngroup.com/topic/information-architecture/all/)
- "Card sort studies help shape information architectures; tree-testing studies evaluate them." — [NN/g IA topic / study guide](https://www.nngroup.com/articles/ia-study-guide/)
- NN/g warns that "segmenting a website's navigation by audience categories will often degrade usability", because users belong to several categories or feel they must check several segments. — [NN/g Navigation topic](https://www.nngroup.com/topic/navigation/all/)
- NN/g notes that prioritising content by user goals and information needs is key to page design. — [NN/g Navigation topic](https://www.nngroup.com/topic/navigation/)
- Hub-and-spoke definition: a central home or dashboard that users leave for destination screens and return to before the next task, with no direct route between spokes. It suits discrete, sequential tasks. It is a poor fit for CMS, design or analytics tools where users hold several contexts at once. The danger point is about 7–9 hub destinations. (This is a secondary aggregator, not NN/g.) — [Information Architecture reference (get-design-done, jsDelivr)](https://cdn.jsdelivr.net/npm/@hegemonart/get-design-done@1.60.4/reference/information-architecture.md)
- When cross-spoke traffic becomes common, move to a fully connected layout such as a persistent tab bar, or a hybrid that adds a few direct links. — [Pattern Playground: Hub and spoke](https://pattern-playground.onrender.com/patterns/hub-and-spoke)
- Tidwell's *Designing Interfaces* lists Hub and Spoke among its structural navigation patterns. — [O'Reilly, Designing Interfaces ch. 3](https://www.oreilly.com/library/view/designing-interfaces/0596008031/ch03s03.html)
- Progressive disclosure applies to IA too: "the very fact that something appears on the initial display tells users that it's important", so top-level navigation should hold only what is frequently needed (NN/g, 2006). — [NN/g, Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/)

### Inferences
- Both audiences describe their goals as tasks: "run a simulation", "see if it matches theory", "show an attack". Neither thinks in terms of components ("coordinator", "PDES engine"). Top-level navigation labels should therefore be task verbs or nouns users already know (for example Run / Results / Networks / Attacks / Workers), with engine names moved to secondary labels.
- The core object is the run, so "home" can be a run list or dashboard. It would show a "Start a run" primary action, recent and running runs with status, and an empty state that teaches (see Q3). This also fills the missing run-history gap.
- Users move between spokes (configure → watch live → read report → compare), so a persistent sidebar or top nav plus a run-centred home (the hybrid) fits better than a strict hub-and-spoke.
- Avoid separate "Expert" and "Novice" navigation trees. The NN/g audience-segmentation warning suggests one IA with layered depth (Q2) is safer.
- A quick card sort or tree test with a few classmates and non-CS friends would be cheap validation for a university project.

### Gaps
- I found no primary NN/g article specifically comparing task-based with tool-based navigation. The hub-and-spoke guidance came from secondary pattern libraries, not NN/g.
- I found no research on IA for scientific or simulation tools specifically.

## Q2. Progressive disclosure and expert/novice modes; plain labels for Greek-symbol parameters

### Takeaway
Show a short primary set of options with good defaults, and put advanced options behind one clearly labelled control. Keep it to two levels at most. NN/g finds this helps both novices (fewer errors) and experts (less scanning). Essential information must stay on screen. Tooltips are only for short, supplementary explanation, and they must be keyboard accessible.

### Cited Findings
- Progressive disclosure "defers advanced or rarely used features to a secondary screen". It improves learnability, efficiency of use and error rate. Novices avoid mistakes, and experts save time by not scanning rarely used features (Nielsen, 3 Dec 2006). — [NN/g, Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/)
- To decide what goes in the primary set, use task analysis, field studies and frequency-of-use data. Analytics alone can't tell real interest from accidental visits. — [NN/g, Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/)
- Usability criteria: get the primary/secondary split right, and make the path to the secondary level obvious, with a label that sets accurate expectations ("information scent"). — [NN/g, Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/)
- More than two levels "typically have low usability". Simplify first, or group advanced features and test. — [NN/g, Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/)
- Staged disclosure (wizards) works when a task divides into distinct steps with little interaction between them. It is problematic when steps are interdependent and users must jump back and forth. — [NN/g, Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/)
- Tooltips: keep essential information on screen, because if the user needs it to finish the task it shouldn't be hidden. Keep them brief, don't repeat the label, support keyboard as well as hover, apply them consistently, label icons rather than relying on tooltips, and don't let them cover the content they describe. "Tooltips are often a fail-safe for users when they can't understand a feature." (Kendrick, 27 Jan 2019) — [NN/g, Tooltip Guidelines](https://www.nngroup.com/articles/tooltip-guidelines/)
- GOV.UK: technical or specialist content is not exempt from plain English. Where a technical term is needed, "always explain it in plain English". — [GOV.UK, Writing for GOV.UK (search snippet; page now redirects to the publishing guidance)](https://www.gov.uk/guidance/content-design/writing-for-gov-uk); [GOV.UK publishing guidance: clear language](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/writing-guidelines/clear-language/)
- UK Home Office pattern: put a plain explanation beside the term, for example "biometrics (your fingerprints and photo)". — [Home Office content style guide: designing for limited English](https://design.homeoffice.gov.uk/content-style-guide/designing-for-limited-english)

### Inferences
- Parameter labelling pattern: lead with the plain-language label and keep the symbol as a secondary tag, for example "Arrival rate (λ) — jobs per second" and "Service rate (μ)". Experts still find their symbol. Novices get meaning without opening a tooltip. This is the GOV.UK/Home Office "term plus explanation" pattern applied to symbols. Not patronising experts: keep the explanation to one short line, put deeper explanation (formulas, M/M/1 assumptions) behind an "i" or "Learn more" pull link, and don't repeat explanations on every screen.
- Derived values like ρ = λ/μ should be shown live with a plain gloss ("Load: 80% busy, stable") rather than as a raw symbol. The fact that a system is unstable when ρ ≥ 1 is essential information, so it belongs on screen as validation, not in a tooltip.
- Presets ("Light load", "Near saturation", "Overloaded") act as primary-level defaults, with exact numeric fields under "Advanced". That keeps to two levels.
- Run setup steps are interdependent (topology affects the partition), so a single form with an advanced section suits it better than a strict wizard. A wizard may suit "first run" only.
- A global "Expert / show symbols" toggle is optional. NN/g's evidence supports a single layered design, with a toggle as a convenience at most.

### Gaps
- I found no controlled study on dual labels (symbol plus plain word) for scientific parameters, or on whether experts find glosses patronising. The labelling pattern above is extrapolated from plain-language guidance.
- I could not fetch the full GOV.UK page text with the specialist-reader evidence. GDS has blogged that specialists also prefer plain English ([GDS blog, "Clarity is king", 2014](https://gds.blog.gov.uk/2014/02/17/guest-post-clarity-is-king-the-evidence-that-reveals-the-desperate-need-to-re-think-the-way-we-write/)), but I did not verify its figures. Defra's figure that "80% of people prefer sentences written in plain English" appeared only in a search summary ([Defra, Inclusive, clear language](https://digital.defra.gov.uk/content/inclusive-clear-language)) and I did not verify it.

## Q3. Onboarding for complex tools: empty states, guided first run, sample scenarios, inline help vs tours

### Takeaway
NN/g's position (2021–2023) is that up-front tutorials and tours ("push revelations") are often skipped, quickly forgotten, and "don't result in better task performance". Contextual "pull revelations" work better: empty states that explain and link to the first action, sample or demo data, and help shown at the moment of need. The exception is a guided first run that has users actually do the task and stays available to revisit.

### Cited Findings
- Tutorials and release-note modals are "push revelations", shown out of context and "typically pushy, devoid of context, and intrusive". They interrupt users, are often skipped, "don't result in better task performance", and are easily forgotten (Laubheimer, 12 Feb 2023). — [NN/g, Onboarding Tutorials vs. Contextual Help](https://www.nngroup.com/articles/onboarding-tutorials/)
- Three mistakes: ignoring the "paradox of the active user" (people want to start immediately), giving out-of-context guidance that is hard to recall, and making tutorials costly or distracting to dismiss. — [NN/g, Onboarding Tutorials vs. Contextual Help](https://www.nngroup.com/articles/onboarding-tutorials/)
- When tutorials help: for novel interaction paradigms (for example AR). ArcGIS was praised because users performed the task rather than watched, and the tutorial stayed in the sidebar for later. — [NN/g, Onboarding Tutorials vs. Contextual Help](https://www.nngroup.com/articles/onboarding-tutorials/)
- Contextual-help guidelines: easy to dismiss and easy to find again, use progressive disclosure, show help alongside each step rather than requiring memorisation, skip guidance for conventional UI, and use research and task analysis to find where help is needed. Pull revelations are harder to build because they depend on inferring the user's goal (Clippy is the cautionary example). — [NN/g, Onboarding Tutorials vs. Contextual Help](https://www.nngroup.com/articles/onboarding-tutorials/)
- Caveat: the article's evidence is qualitative and observational. It reports no sample sizes or effect sizes. — [NN/g, Onboarding Tutorials vs. Contextual Help](https://www.nngroup.com/articles/onboarding-tutorials/)
- Empty states have three jobs (Kaplan, 19 Sep 2021):
  - Communicate system status. "Totally empty states cause confusion about how and whether the system is working", and "No records" should not show while data is still loading.
  - Increase learnability with in-context learning cues, for example "Star your favorites to list them here".
  - Provide direct pathways: "Provide direct pathways (i.e., links) to getting started with key tasks related to populating the empty state". Loggly's offer to load demo data is one example.
  — [NN/g, Designing Empty States in Complex Applications](https://www.nngroup.com/articles/empty-state-interface-design/)

### Inferences
- Empty home or run list: one sentence on what a run is, a primary "Start your first run" button, and a "Try a sample scenario" option (for example an M/M/1 queue at 80% load, or a sample attack campaign), modelled on Loggly's demo data. That gives examiners a one-click path to something meaningful.
- Ship a small set of named sample scenarios, each showing one capability (queueing vs theory, packet network, partitioned parallel run, attack campaign). They work as onboarding and as demo scripts (Q5).
- Avoid a modal product tour on load. If a guided first run is wanted, make it hands-on (the user clicks Run on the sample) and keep it reachable from a persistent Help/Guide entry.
- Empty results and network panels should say why they are empty ("No workers connected — start a node with …") rather than show blank charts.

### Gaps
- I found no quantitative, peer-reviewed evidence on product-tour effectiveness. Vendor statistics (Appcues, Pendo, Chameleon) exist but were not consulted because of bias. The NN/g evidence is qualitative.

## Q4. Writing results for non-experts: verdict-first summaries and explaining confidence intervals

### Takeaway
Lead with the conclusion (inverted pyramid), then supporting detail. On uncertainty, the van der Bles et al. (PNAS 2020, N=5,780) experiments found that showing a numeric uncertainty range barely lowers trust, so it is safe to show CIs. CHI and IEEE VIS research shows lay readers misread standard error bars and CIs. Confidence intervals inflate perceived effect size compared with prediction intervals. Quantile dotplots, hypothetical outcome plots (HOPs) and prediction intervals help.

### Cited Findings
- Inverted pyramid: "the most important information (or what might even be considered the conclusion) is presented first". It supports early mental-model formation, lowers interaction cost, and serves skimmers, because "users don't read carefully online" (Schade, 11 Feb 2018). — [NN/g, Inverted Pyramid](https://www.nngroup.com/articles/inverted-pyramid/)
- Van der Bles, van der Linden, Freeman & Spiegelhalter (PNAS 2020) ran five experiments, including a preregistered national replication and a BBC News field experiment, with 5,780 participants. Communicating uncertainty raised perceived uncertainty but caused only a small drop in trust in the numbers and the source. The drop was mostly from verbal rather than numeric-range expressions of uncertainty. (Based on the abstract and summaries; I did not check the full text.) — [Cambridge repository](https://www.repository.cam.ac.uk/handle/1810/304699); [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC7149229); [secondary summary, AI Impacts blog](https://blog.aiimpacts.org/p/paper-summary-the-effects-of-communicating)
- Hofman, Goldstein & Hullman (CHI 2020), Experiment 1 (n≈1000): participants shown 95% confidence intervals were willing to pay more for a treatment and overestimated its effect, compared with those shown 95% prediction intervals. In Experiment 2, axis rescaling reduced error, but less than prediction intervals or animated HOPs. Showing inferential uncertainty led people to underestimate the variability of individual outcomes. — [Hullman Lab, Visualizing Inferential Uncertainty](https://www.hullmanlab.northwestern.edu/paper/2020/02/01/visualizing-inferential-uncertainty.html); [PDF](https://mucollective.northwestern.edu/files/2020-Visualizing-Inferential-Uncertainty.pdf)
- Kale, Kay & Hullman (IEEE VIS 2020, preregistered): compared 95% intervals, HOPs, densities and quantile dotplots, each with and without means. Readers tended to discount uncertainty, and adding a mean mark encouraged it. — [Kale et al. 2020 PDF](https://mucollective.northwestern.edu/files/2020%20-%20Kale,%20Visual%20Reasoning%20Strategies%20for%20Effect%20Size%20Judgements.pdf); [arXiv 2007.14516](https://arxiv.org/pdf/2007.14516v3.pdf)
- Hullman, Resnick & Adar (PLOS ONE 2015): error bars are hard for lay readers to interpret, and the high error rates seen are unlikely to come from lack of expertise alone. HOPs (animated draws) improved some judgements. — [HOPs PLOS PDF](https://mucollective.northwestern.edu/files/2015-HOPs-PLOS.pdf); [PMC4646698](https://pmc.ncbi.nlm.nih.gov/articles/PMC4646698)
- Hullman et al. (InfoVis 2017), "Imagining Replications": users who graphically predicted replication uncertainty and then saw their predictions compared with outcomes showed better awareness of replication uncertainty. — [Imagining Replications PDF](https://mucollective.northwestern.edu/files/2017-ImaginingReplications-InfoVis.pdf)
- Padilla et al. (2021), "Uncertain About Uncertainty": people combine quantitative uncertainty (quantile dotplots) with qualitative confidence labels (low/medium/high), and update in the direction of both. — [PMC7868089](https://pmc.ncbi.nlm.nih.gov/articles/PMC7868089)

### Inferences
- Report structure, verdict first:
  1. A headline sentence, for example "Simulated waiting time matches queueing theory: 2.0 s measured vs 2.0 s predicted, within the expected range."
  2. A simple verdict badge ("Matches theory" / "Differs from theory").
  3. A chart.
  4. A detail table with CIs, replications and the formula, expanded by default for experts or collapsed for demo mode.
- Explain a CI in plain words: "We ran the simulation 30 times. 95% confidence interval: the true average is very likely between 1.9 s and 2.1 s." Use numeric ranges rather than vague verbal hedges, which van der Bles found cost more trust.
- p2p-sim's CIs are about the mean across replications, which is the right inferential quantity for checking against theory. Per Hofman et al., label them clearly as "range for the average" so non-experts don't read them as the spread of individual jobs. Consider also showing the per-replication points (dot strip) so the variation is visible, which approximates the disaggregated, dotplot-style displays that help.
- Pairing a qualitative confidence word with the numeric range is supported by Padilla et al. 2021, for example "High confidence: 30 replications, narrow interval".
- An optional demo device is to animate replication results arriving (HOP-like), which fits the live-progress view.

### Gaps
- I did not fetch the full texts of van der Bles 2020 or Kale 2020. Details rest on abstracts and summaries.
- I found no study specifically on lay understanding of "simulation vs analytic theory" comparisons.
- I did not search data-journalism style guides (FT, BBC, Our World in Data) on CI wording.

## Q5. Designing for live demos and presentations

### Takeaway
There is no authoritative standard for software UI demos. Slide-legibility guidance converges on roughly 18–24 pt minimum text, larger for big rooms, high contrast, and testing from the back row. A distance-based rule (minimum text height ≈ viewing distance ÷ 500) offers a more principled check.

### Cited Findings
- 20 pt is "the absolute minimum" for text projected to a large audience. — [University of Florida IFAS Extension, WC104](https://edis.ifas.ufl.edu/publication/WC104/pdf)
- Avoid fonts smaller than 18 pt, use larger sizes for big rooms, and keep high contrast between background and text. — [Microsoft Support, Tips for an effective presentation](https://support.microsoft.com/office/tips-for-creating-and-delivering-an-effective-presentation-f43156b0-20d2-4c51-8345-0c337cefb88b)
- 36 pt or larger for overhead visuals, check readability from the back row, and avoid yellow and some greens and pinks, which wash out when projected. — [University of Washington DO-IT](https://www.washington.edu/doit/node/4406)
- Minimum text height ≈ maximum viewing distance ÷ 500 (for example 40 mm at 20 m). — [ProAV Projection Rules](https://www.proav.de/video/projectionrules.html)
- One accessibility practitioner suggested WCAG AAA, or even 10:1 contrast, for projection. Another questioned whether WCAG formulas account for ambient light. This is practitioner opinion, not a standard. — [WebAIM discussion thread](https://webaim.org/discussion/mail_message?id=26429)

### Inferences
- Add a "Presentation mode" toggle: root font scale up (for example 125–150%), thicker chart strokes, larger axis labels, a light high-contrast theme (projectors wash out dark themes and low-contrast colours), chrome and advanced panels hidden, and the plain-language verdict made prominent.
- Make demos presenter-friendly: named sample scenarios that launch in one click (Q3), deterministic seeds so the demo repeats reliably, and a run history so a previously completed run can be shown if live workers fail.
- Use the distance ÷ 500 rule to sanity-check the key numbers and verdict text for the actual demo room size.

### Gaps
- I found no HCI research on legibility of live software or dashboards at projector distance. All the figures above come from slide guidance and are inconsistent (18, 20 and 36 pt).

## Q6. Status and feedback design for long-running jobs

### Takeaway
Use Nielsen's response-time limits. Under 0.1 s needs no indicator. Above 1 s, show that the system is working. Above 10 s, show percent-done, an estimate of time remaining, and a way to cancel. Feedback must be immediate, and status should be visible persistently, because users need state to keep control and trust.

### Cited Findings
- 0.1 s feels instantaneous. 1.0 s keeps the flow of thought, so anything over 1 s needs a "working" indication. 10 s is the limit of attention, so longer operations need a percent-done indicator, a clear way to interrupt, and an indication of when the operation will finish (Nielsen 1993, web update 2014; pre-2018 but still canonical). — [NN/g, Response Times: The 3 Important Limits](https://www.nngroup.com/articles/response-times-3-important-limits/)
- Use a progress indicator for anything over about 1 s. Use a looped spinner for about 2–10 s, with text such as "Loading comments…". Use percent-done for 10 s or more, or for record series ("Updating address 3 of 50"). Avoid static "Loading…" text. Give a general time estimate with a buffer rather than false precision, show step counts, and offer a stop. Users with a looping progress bar were willing to wait about 3× longer than users with no indicator (Nah 2004, cited). (Sherwin, 26 Oct 2014; pre-2018.) — [NN/g, Progress Indicators](https://www.nngroup.com/articles/progress-indicators/)
- Visibility of system status: "A lack of information often equates to a lack of control". Predictability builds trust, "no action with consequences to users should be taken without informing them", and the system should share backend state that affects the user (Harley, 3 Jun 2018). — [NN/g, Visibility of System Status](https://www.nngroup.com/articles/visibility-system-status/)
- Empty or loading states must not show "no data" while loading, because users may stop waiting. — [NN/g, Empty States (2021)](https://www.nngroup.com/articles/empty-state-interface-design/)

### Inferences
- Run states should be explicit and named in plain words (Queued → Running → Finished / Failed / Cancelled) on the home run list, with a persistent status chip in the header for any active run.
- Live progress: "Replication 12 of 30", per-worker progress, a rough time remaining ("about 2 min left"), and a Cancel button. Indeterminate spinners alone are wrong for multi-minute simulations.
- Show backend state that matters to the user: number of connected workers, a worker dropping out, and partitions waiting on synchronisation in PDES. Translate it into its effect ("1 worker disconnected — its work was reassigned") rather than internal jargon.
- Acknowledge clicks within 0.1 s (button pressed or disabled state, "Starting…") so users don't double-submit runs.
- Finished runs should notify (toast or badge) and link straight to the verdict-first report.

### Gaps
- I did not consult design-system pages (Carbon, Material, USWDS, Atlassian) on progress and notification components for this note. Their component guidance would add concrete specs.
- I found no current (2018+) quantitative replication of the "3× longer wait" figure.
