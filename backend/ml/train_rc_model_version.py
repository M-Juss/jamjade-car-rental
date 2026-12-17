"""Train a new RC-only 35-feature candidate from an approved immutable selection."""
import hashlib
import json
import math
import sys
from collections import Counter, defaultdict

import numpy as np
from sklearn.base import clone
from sklearn.model_selection import GroupKFold
from threadpoolctl import threadpool_limits
from train_pilot_v2 import CLASSES, environment, metrics, models, require

EXPERIMENT = 'acceleration-scale-5pct-v1'
SCALE_EXPERIMENT = 'motion-scale-86-v1'
FROUDE_EXPERIMENT = 'giorno-wheelbase-froude-v1'
TRANSFORMED = (SCALE_EXPERIMENT, FROUDE_EXPERIMENT)


def augment_acceleration(x, y):
    """Positive scaling commutes with the first 15 acceleration statistics.

    Gyroscope statistics and all five yaw features are unchanged. This is
    equivalent to scaling processed acceleration before feature extraction.
    Call only after splitting so validation contains original examples only.
    """
    variants = [x]
    for factor in (0.95, 1.05):
        copy = x.copy()
        copy[:, :15] *= factor
        variants.append(copy)
    return np.concatenate(variants), np.tile(y, 3)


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
    augmentation = payload.get('augmentation')
    require(augmentation in (None, EXPERIMENT, *TRANSFORMED), 'Unsupported augmentation recipe.')
    scaled = None
    if augmentation in TRANSFORMED:
        scaled = np.asarray([r.get('scaled_features', []) for r in rows], dtype=np.float64)
        require(scaled.shape == x.shape and np.isfinite(scaled).all(), 'Scaled feature pairs differ.')
        # Time, counts and ratios keep their units; only dimensional signals scale.
        if augmentation == SCALE_EXPERIMENT:
            factors = np.ones(35); factors[:30] = 86; factors[31] = 86
            require(np.allclose(scaled, x * factors, rtol=1e-10, atol=1e-10), 'Scaled sample features differ.')
    predictions = np.empty(len(y), dtype=object)
    baseline_predictions = np.empty(len(y), dtype=object)
    scaled_predictions = np.empty(len(y), dtype=object)
    splitter = GroupKFold(n_splits=min(5, len(set(groups))))
    with threadpool_limits(limits=1):
        for development, validation in splitter.split(x, y, g):
            require(set(y[development]) == set(CLASSES), 'A validation split has insufficient training class coverage.')
            train_x, train_y = x[development], y[development]
            if augmentation:
                baseline_predictions[validation] = clone(recipe).fit(train_x, train_y).predict(x[validation])
                if augmentation in TRANSFORMED:
                    train_x = scaled[development]
                else:
                    train_x, train_y = augment_acceleration(train_x, train_y)
            fitted = clone(recipe).fit(train_x, train_y); predictions[validation] = fitted.predict(x[validation])
            if augmentation in TRANSFORMED:
                # Same held-out sessions, now in matching units; no refit or label changes.
                scaled_predictions[validation] = fitted.predict(scaled[validation])
        train_x, train_y = (scaled, y) if augmentation in TRANSFORMED else (augment_acceleration(x, y) if augmentation else (x, y))
        fitted = clone(recipe).fit(train_x, train_y)
    forest = {'version': 'rc-runtime-forest-v1', 'feature_count': 35, 'classes': fitted.classes_.tolist(),
              'trees': [{'left': t.tree_.children_left.tolist(), 'right': t.tree_.children_right.tolist(),
                         'feature': t.tree_.feature.tolist(), 'threshold': t.tree_.threshold.tolist(),
                         'value': t.tree_.value[:, 0, :].tolist()} for t in fitted.estimators_]}
    forest['model_sha256'] = hashlib.sha256(json.dumps(forest, sort_keys=True, separators=(',', ':'), allow_nan=False).encode()).hexdigest()
    validation = {**metrics(y.tolist(), predictions.tolist()), 'method': 'grouped-session-cross-validation-v1',
                  'folds': splitter.n_splits, 'group_count': len(set(groups)), 'class_counts': dict(Counter(targets)), 'scope': 'RC research validation'}
    if augmentation:
        validation.update({'scope': 'Experimental RC augmentation; motorcycle accuracy unverified',
                           'augmentation': augmentation, 'factors': [86] if augmentation == SCALE_EXPERIMENT else [0.95, 1.05],
                           'original_examples': len(rows), 'fit_examples': len(train_y),
                           'unaugmented_comparison': metrics(y.tolist(), baseline_predictions.tolist())})
    if augmentation == SCALE_EXPERIMENT:
        validation.update({'scope': 'Scaled RC training, unscaled RC validation; real-vehicle accuracy unverified',
                           'training_input': 'six prepared signals multiplied by 86 before feature extraction',
                           'validation_input': 'unscaled held-out sessions', 'live_scaling': False,
                           'scaled_input_comparison': {
                               **metrics(y.tolist(), scaled_predictions.tolist()),
                               'validation_input': 'held-out six-axis signals multiplied by 86',
                               'scope': 'Matched-scale RC experiment only; real-vehicle accuracy unverified'}})
    if augmentation == FROUDE_EXPERIMENT:
        time_factor = math.sqrt(1312 / 213)
        validation.update({'scope': 'Froude-derived RC experiment; motorcycle accuracy unverified',
                           'factors': {'time': time_factor, 'acceleration': 1, 'gyroscope': 1 / time_factor},
                           'training_input': 'time-stretched prepared RC intervals resampled at 50 Hz',
                           'validation_input': 'original untransformed held-out RC intervals', 'live_scaling': False,
                           'scaled_input_comparison': {
                               **metrics(y.tolist(), scaled_predictions.tolist()),
                               'validation_input': 'Froude-derived copies of held-out RC intervals',
                               'scope': 'Synthetic transformed RC validation; not motorcycle validation'}})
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
