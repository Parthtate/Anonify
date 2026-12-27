# Moderation model

The classifier that screens every note. Trained offline in Python, then exported so
inference runs inside the Next.js app in TypeScript — no Python at request time.

## Files

| File | Tracked | What it is |
|---|---|---|
| `train_model.py` | yes | Trains TF-IDF + logistic regression on the Jigsaw dataset |
| `export_model.py` | yes | Exports the fitted weights to `src/lib/moderation-model.ts` |
| `make_fixtures.py` | yes | Generates `fixtures-moderation.json` from the real model |
| `verify_port.mjs` | yes | Asserts the TypeScript port matches scikit-learn exactly |
| `export_reports.mjs` | yes | Exports reported notes as labelled rows (`reported.csv`) |
| `predict.py` | yes | The original Python CLI predictor, kept for reference — the app no longer calls it |
| `vectorizer.pkl`, `offensive_language_model.pkl` | yes | The fitted model (small) |
| `labeled_data.csv` | yes | Davidson tweet dataset, used for fixtures and evaluation |
| `train.csv` | **no** | 65 MB — download it (see below) |
| `reported.csv` | **no** | Generated, and real abuse sent to real users — gitignored |

## Getting the training data

`train.csv` is not committed, because a 65 MB file in git is paid for by every clone,
forever. Download it from the Jigsaw Toxic Comment Classification Challenge:

<https://www.kaggle.com/c/jigsaw-toxic-comment-classification-challenge/data>

Put `train.csv` in this folder. Everything resolves relative to the scripts, so no
paths need editing.

## Retraining end to end

```bash
pip install pandas scikit-learn==1.7.0 joblib   # 1.7.0 fitted the committed .pkl files (their _sklearn_version)
python ml/train_model.py      # fits the model, writes the two .pkl files
python ml/export_model.py     # regenerates src/lib/moderation-model.ts
python ml/make_fixtures.py    # regenerates the parity fixtures
npm run verify:moderation     # fails if the TS port drifts from scikit-learn
```

The last step is the important one: it checks every fixture through the TypeScript
implementation the app actually uses, and fails on any disagreement about whether a
message is blocked.

## Learning from what gets through

The report button in the inbox is the only source of in-domain labels this project has.
A reported note is abuse the shipped classifier scored as acceptable, written in the
mix of English, Hindi and Marathi the app actually receives — which is precisely what
the Jigsaw corpus of English Wikipedia comments does not contain.

```bash
node ml/export_reports.mjs            # summary only, writes nothing
node ml/export_reports.mjs --write    # writes ml/reported.csv
```

The summary splits reports two ways, because they call for different fixes:

- **scored under 20%** — a vocabulary gap. The model has never seen these words. More
  data helps; character n-grams would help more.
- **scored 40% or more** — a threshold gap. The model was already suspicious and
  `OFFENSIVE_THRESHOLD` let it past. Lowering the threshold fixes these without any
  retraining, at the cost of more false positives.

`train_model.py` picks `reported.csv` up automatically when it exists.

**Be realistic about the effect.** A few dozen reported rows concatenated onto ~160,000
Jigsaw rows will not visibly move the model — they are 0.03% of the training set at
weight 1. The loop earns its keep either at volume, or by upweighting: pass a
`sample_weight` array through `train_test_split` and into `model.fit`, giving reported
rows a weight of 20 or more. That knob is deliberately not turned yet; there is no
point tuning it before there is anything to tune on.

After retraining, the full chain has to run or the app keeps serving the old weights:

```bash
python ml/train_model.py && python ml/export_model.py && python ml/make_fixtures.py
npm run verify:moderation   # TS port still matches scikit-learn
npm run verify:prompts      # the app's own starter prompts are still sendable
```

That last step matters more than it looks: retraining can start blocking the app's own
suggestions, and `verify:prompts` is what catches it.

## How it works

Each note is lowercased and split into words, TF-IDF weighted over a 10,000-word
vocabulary, and scored by a logistic regression trained on ~160,000 labelled
Wikipedia comments. Scores at or above `OFFENSIVE_THRESHOLD` (0.7) are blocked.

`src/lib/moderate.ts` also carries a hard blocklist of transliterated Hindi and
Marathi slurs. The English-trained model scores those as harmless, so the list runs
first — that is why a blocked note can show a low probability.

## Known limits

- Catches roughly half of all toxic comments at the shipped threshold, with ~0.3% of
  ordinary notes wrongly blocked. Tuned to avoid punishing innocent messages.
- Only the `toxic` label was used for training, so it is weak on comments labelled
  purely as insult, obscene or threat (~7% caught).
- Blind to deliberate obfuscation (`st*pid`, `f u c k`), sarcasm, and politely
  phrased threats.
- Using all six Jigsaw labels plus `labeled_data.csv`, and adding character n-grams,
  are the obvious next improvements.
- Reported notes are concatenated at weight 1, so they are statistically invisible
  until there are thousands of them. Upweighting is the fix — see above.
