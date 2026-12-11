"""Measure the SHIPPED model, so the figures published in the Terms have a source.

Read-only on purpose: train_model.py overwrites offensive_language_model.pkl, and
those committed artifacts are what ml/fixtures-moderation.json and the TypeScript
port in src/lib/moderation-model.ts were generated from. Retraining to get a
number would silently replace the model the app actually runs.

Run: python ml/evaluate_model.py
"""

import os

import joblib
import pandas as pd
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import train_test_split

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SHIPPED_THRESHOLD = 0.7  # must match OFFENSIVE_THRESHOLD in src/lib/moderate.ts

TRAIN_CSV = os.path.join(BASE_DIR, 'train.csv')
if not os.path.exists(TRAIN_CSV):
    raise SystemExit(f'Missing {TRAIN_CSV}. See ml/README.md for the download link.')

# reported.csv is deliberately left out: it is in-domain abuse added at retraining
# time, and including it here would measure a corpus the shipped model never saw.
data = pd.read_csv(TRAIN_CSV)[['comment_text', 'toxic']].dropna()

model = joblib.load(os.path.join(BASE_DIR, 'offensive_language_model.pkl'))
vectorizer = joblib.load(os.path.join(BASE_DIR, 'vectorizer.pkl'))

# transform, never fit: the committed vectorizer is the shipped feature space.
X = vectorizer.transform(data['comment_text'])
y = data['toxic']

# Same split as train_model.py, so this is the fold the model was held out from.
_, X_test, _, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

scores = model.predict_proba(X_test)[:, 1]
print(f'Held-out rows: {len(y_test)}  (positives: {int(y_test.sum())})')
print(f'ROC AUC: {roc_auc_score(y_test, scores):.4f}')
print()
print('threshold   caught (recall)   wrongly blocked (FPR)')
positives = y_test == 1
negatives = ~positives
for t in (0.5, 0.6, SHIPPED_THRESHOLD, 0.8, 0.9):
    flagged = scores >= t
    recall = flagged[positives].mean()
    fpr = flagged[negatives].mean()
    mark = '  <- shipped' if t == SHIPPED_THRESHOLD else ''
    print(f'  {t:.2f}         {recall * 100:5.1f}%            {fpr * 100:5.2f}%{mark}')
print()
print('NOTE: assumes train.csv is the same corpus the committed .pkl was fitted on.')
print('If it was re-downloaded since, the split differs and these are optimistic.')
