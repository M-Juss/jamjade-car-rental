"""Train a new RC-only 35-feature candidate from an approved immutable selection."""
import hashlib
import json
import sys
from collections import Counter, defaultdict

import numpy as np
from sklearn.base import clone
from sklearn.model_selection import GroupKFold
from threadpoolctl import threadpool_limits
from train_pilot_v2 import CLASSES, environment, metrics, models, require


def train(payload):
    environment()
    require(payload.get('version') == 'rc-model-training-v1', 'Training contract differs.')
    rows = payload.get('examples', [])
    require(0 < len(rows) <= 10000 and len({r['id'] for r in rows}) == len(rows), 'Training examples differ.')
    matrix, targets, groups = [], [], []
    coverage = defaultdict(set)
    for row in rows:
        values = row['features']
        require(isinstance(values, list) and len(values) == 35 and all(type(v) in (int, float) and np.isfinite(v) for v in values), 'Invalid feature vector.')
        require(row['target'] in CLASSES and isinstance(row['group'], str) and row['group'], 'Invalid target or session.')
        matrix.append(values); targets.append(row['target']); groups.append(row['group']); coverage[row['target']].add(row['group'])
    require(set(targets) == set(CLASSES) and all(len(coverage[c]) >= 2 for c in CLASSES), 'Every maneuver needs reviewed examples from at least two sessions.')
    require(len(set(groups)) >= 3, 'At least three independent research sessions are required.')
    x = np.asarray(matrix, dtype=np.float64); y = np.asarray(targets); g = np.asarray(groups)
    recipe = models()['balanced_random_forest']
    predictions = np.empty(len(y), dtype=object)
    splitter = GroupKFold(n_splits=min(5, len(set(groups))))
    with threadpool_limits(limits=1):
        for development, validation in splitter.split(x, y, g):
            require(set(y[development]) == set(CLASSES), 'A validation split has insufficient training class coverage.')
            fitted = clone(recipe).fit(x[development], y[development]); predictions[validation] = fitted.predict(x[validation])
        fitted = clone(recipe).fit(x, y)
    forest = {'version': 'rc-runtime-forest-v1', 'feature_count': 35, 'classes': fitted.classes_.tolist(),
              'trees': [{'left': t.tree_.children_left.tolist(), 'right': t.tree_.children_right.tolist(),
                         'feature': t.tree_.feature.tolist(), 'threshold': t.tree_.threshold.tolist(),
                         'value': t.tree_.value[:, 0, :].tolist()} for t in fitted.estimators_]}
    forest['model_sha256'] = hashlib.sha256(json.dumps(forest, sort_keys=True, separators=(',', ':'), allow_nan=False).encode()).hexdigest()
    validation = {**metrics(y.tolist(), predictions.tolist()), 'method': 'grouped-session-cross-validation-v1',
                  'folds': splitter.n_splits, 'group_count': len(set(groups)), 'class_counts': dict(Counter(targets)), 'scope': 'RC research validation'}
    return {'forest': forest, 'validation': validation, 'parity': [
        {'features': matrix[i], 'probabilities': fitted.predict_proba(x[i:i+1])[0].tolist()} for i in range(min(100, len(rows)))]}


if __name__ == '__main__':
    try:
        raw = sys.stdin.read(16 * 1024 * 1024 + 1)
        require(len(raw) <= 16 * 1024 * 1024, 'Training input exceeds limit.')
        print(json.dumps(train(json.loads(raw)), allow_nan=False, separators=(',', ':')))
    except Exception:
        # Original readings and worker traces never enter browser responses or logs.
        sys.exit('The reviewed training selection or pinned environment is invalid.')
