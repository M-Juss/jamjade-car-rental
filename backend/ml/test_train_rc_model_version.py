import sys, unittest

import numpy as np
from unittest.mock import patch
from train_rc_model_version import train, augment_acceleration, EXPERIMENT, SCALE_EXPERIMENT, FROUDE_EXPERIMENT
from train_pilot_v2 import CLASSES
class TrainingTests(unittest.TestCase):
    def payload(self):
        return {'version':'rc-model-training-v1','examples':[
            {'id':f'{g}-{c}-{n}', 'group':f'synthetic-session-{g}', 'target':c,
             'features':[float(i*5+j*.1+n*.01+g*.001) for j in range(35)]}
            for g in range(3) for i,c in enumerate(CLASSES) for n in range(2)]}
    def test_grouped_candidate_and_reproducible_weights(self):
        p=self.payload(); a=train(p); b=train(p)
        self.assertEqual(a['forest']['model_sha256'],b['forest']['model_sha256'])
        self.assertEqual(len(a['forest']['trees']),300)
        self.assertEqual(a['forest']['feature_count'],35)
        self.assertEqual(a['validation']['group_count'],3)
        self.assertEqual(a['validation']['folds'],3)
        self.assertEqual(set(a['validation']['per_class']),set(CLASSES))
        self.assertEqual(len(a['parity']),42)
    def test_blocks_incomplete_or_invalid_inputs(self):
        for change in ['class','group','feature','duplicate']:
            p=self.payload()
            if change=='class': p['examples']=[r for r in p['examples'] if r['target']!=CLASSES[0]]
            if change=='group':
                for r in p['examples']: r['group']='same-session'
            if change=='feature': p['examples'][0]['features'][0]=float('nan')
            if change=='duplicate': p['examples'][1]['id']=p['examples'][0]['id']
            with self.subTest(change=change),self.assertRaises(ValueError): train(p)
    def test_acceleration_only_scaling(self):
        x = np.arange(70, dtype=float).reshape(2, 35)
        y = np.array(['a', 'b'])
        original = x.copy()
        scaled, targets = augment_acceleration(x, y)
        np.testing.assert_array_equal(x, original)
        np.testing.assert_allclose(scaled[2:4, :15], x[:, :15] * .95)
        np.testing.assert_allclose(scaled[4:, :15], x[:, :15] * 1.05)
        for block in (scaled[:2], scaled[2:4], scaled[4:]):
            np.testing.assert_array_equal(block[:, 15:], x[:, 15:])
        self.assertEqual(targets.tolist(), ['a', 'b'] * 3)

    def test_augments_only_development_folds_and_scores_originals(self):
        p = self.payload()
        p['augmentation'] = EXPERIMENT
        with patch('train_rc_model_version.augment_acceleration', wraps=augment_acceleration) as augment:
            result = train(p)
        self.assertEqual([len(call.args[0]) for call in augment.call_args_list], [28, 28, 28, 42])
        validation = result['validation']
        self.assertEqual(validation['original_examples'], 42)
        self.assertEqual(validation['fit_examples'], 126)
        self.assertEqual(sum(validation['class_counts'].values()), 42)
        self.assertIn('unaugmented_comparison', validation)
        self.assertEqual(len(result['parity']), 42)
        self.assertEqual(result['forest']['model_sha256'], train(p)['forest']['model_sha256'])

    def test_scale_recipe_trains_only_scaled_rows_and_validates_unscaled_sessions(self):
        p = self.payload(); p['augmentation'] = SCALE_EXPERIMENT
        factors = np.ones(35); factors[:30] = 86; factors[31] = 86
        for row in p['examples']:
            row['scaled_features'] = (np.array(row['features']) * factors).tolist()
        original = np.array([r['features'] for r in p['examples']])
        from sklearn.base import clone as real_clone
        fits, evaluations = [], []
        def tracked_clone(recipe):
            estimator = real_clone(recipe)
            fit, predict = estimator.fit, estimator.predict
            def tracked_fit(x, y):
                fits.append(x.copy()); return fit(x, y)
            def tracked_predict(x):
                evaluations.append(x.copy()); return predict(x)
            estimator.fit, estimator.predict = tracked_fit, tracked_predict
            return estimator
        with patch('train_rc_model_version.clone', side_effect=tracked_clone):
            result = train(p)
        # Each fold fits its unscaled comparator, then the scaled candidate.
        self.assertEqual([len(x) for x in fits], [28,28,28,28,28,28,42])
        for i in (0,2,4):
            np.testing.assert_allclose(fits[i+1], fits[i] * factors)
        np.testing.assert_allclose(fits[-1], original * factors)
        for i, x in enumerate(evaluations):
            sources = original * factors if i % 3 == 2 else original
            self.assertTrue(all(any(np.array_equal(row, source) for source in sources) for row in x))
        self.assertEqual(len(evaluations), 9)
        self.assertEqual(result['validation']['scaled_input_comparison']['accuracy'], result['validation']['unaugmented_comparison']['accuracy'])
        self.assertEqual(result['validation']['scaled_input_comparison']['per_class'], result['validation']['unaugmented_comparison']['per_class'])
        self.assertEqual(result['validation']['fit_examples'], 42)
        self.assertEqual(result['validation']['factors'], [86])
        self.assertFalse(result['validation']['live_scaling'])
        self.assertEqual(result['forest']['model_sha256'], train(p)['forest']['model_sha256'])
        p['examples'][0]['scaled_features'][32] *= 86
        with self.assertRaises(ValueError): train(p)

    def test_froude_recipe_scores_original_and_transformed_heldout_without_extra_training_rows(self):
        p = self.payload(); p['augmentation'] = FROUDE_EXPERIMENT
        factor = (1312 / 213) ** .5
        for row in p['examples']:
            # Synthetic paired inputs: real duration/phase recomputation is covered in PHP.
            derived = np.array(row['features']); derived[15:30] /= factor
            derived[33:35] *= factor
            row['scaled_features'] = derived.tolist()
        a = train(p); b = train(p)
        self.assertEqual(a['forest']['model_sha256'], b['forest']['model_sha256'])
        self.assertEqual(a['validation']['original_examples'], 42)
        self.assertEqual(a['validation']['fit_examples'], 42)
        self.assertEqual(a['validation']['factors']['acceleration'], 1)
        self.assertAlmostEqual(a['validation']['factors']['gyroscope'], 1 / factor)
        self.assertFalse(a['validation']['live_scaling'])
        self.assertIn('scaled_input_comparison', a['validation'])
        self.assertEqual(len(a['parity']), 42)
        p['examples'][0]['scaled_features'][0] = float('nan')
        with self.assertRaises(ValueError): train(p)

    def test_rejects_unknown_augmentation(self):
        p = self.payload()
        p['augmentation'] = 'multiply-everything-by-five'
        with self.assertRaises(ValueError):
            train(p)

if __name__ == '__main__':
    unittest.main()
