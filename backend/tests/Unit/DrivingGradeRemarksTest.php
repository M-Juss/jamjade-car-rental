<?php

use App\Support\DrivingGradeRemarks;

it('rounds to one decimal and classifies boundaries without overlaps', function (?float $score, ?float $display, ?string $remark) {
    expect(DrivingGradeRemarks::rounded($score))->toBe($display)->and(DrivingGradeRemarks::forScore($score))->toBe($remark);
})->with([
    [null, null, null], [0.0, 0.0, 'poor'], [59.94, 59.9, 'poor'], [59.95, 60.0, 'average'], [60.0, 60.0, 'average'],
    [74.94, 74.9, 'average'], [74.95, 75.0, 'good'], [75.0, 75.0, 'good'], [89.94, 89.9, 'good'], [89.95, 90.0, 'great'], [100.0, 100.0, 'great'],
]);

it('covers every displayed tenth with exactly one band', function () {
    foreach (range(0, 1000) as $tenth) {
        $score = $tenth / 10;
        $matches = array_filter(DrivingGradeRemarks::BANDS, fn ($band) => $score >= $band['minimum'] && $score <= $band['maximum']);
        expect(count($matches))->toBe(1)->and(DrivingGradeRemarks::forScore($score))->toBe(array_key_first($matches));
    }
});

it('presents remarks without changing score evidence or inventing pending grades', function () {
    $grade = DrivingGradeRemarks::present(['score' => 89, 'status' => 'final', 'sync_incomplete' => true]);
    expect($grade['score'])->toBe(89)->and($grade['display_score'])->toBe(89.0)->and($grade['remarks'])->toBe('good')
        ->and($grade['sync_incomplete'])->toBeTrue()->and($grade['remark_bands'])->toHaveCount(4);
    expect(DrivingGradeRemarks::present(['score' => null, 'status' => 'not_graded'])['remarks'])->toBeNull()
        ->and(DrivingGradeRemarks::present(['score' => 100, 'status' => 'pending'])['remarks'])->toBeNull();
});
