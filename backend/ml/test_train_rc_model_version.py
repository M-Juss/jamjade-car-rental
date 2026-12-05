import sys, unittest

from train_rc_model_version import train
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
if __name__ == '__main__':
    unittest.main()
