<?php

namespace App\Http\Controllers\Web\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Research\ActivateRcModelRequest;
use App\Http\Requests\Research\ListRcTrainingRecordingsRequest;
use App\Http\Requests\Research\TrainRcModelRequest;
use App\Http\Resources\RcModelVersionResource;
use App\Http\Resources\RcNativeRecordingResource;
use App\Models\RcModelVersion;
use App\Models\RcMountVersion;
use App\Services\RcBaselineTrainingService;
use App\Services\RcModelDatasetService;
use App\Services\RcModelRegistry;
use App\Services\RcModelTrainingService;
use App\Services\RcModelTrainingSourceService;
use App\Services\RcResearchAccessService;
use App\Traits\ApiResponseTrait;
use Illuminate\Http\Request;

class RcModelTrainingController extends Controller
{
    use ApiResponseTrait;

    private function enabled(): void
    {
        abort_unless(app(RcResearchAccessService::class)->enabled(), 403, 'RC research is unavailable.');
    }

    public function index(Request $request, RcModelRegistry $registry, RcModelTrainingService $training, RcBaselineTrainingService $baseline)
    {
        $this->enabled();

        $versions = RcModelVersion::where('user_id', $request->user()->id)->latest()->limit(100)->get()
            ->reject(fn ($model) => isset($model->training_basis['experiment']))->values();

        return $this->success('RC model versions fetched.', ['active' => $registry->state(), 'baseline' => $baseline->modelSummary(),
            'training_available' => $training->available(), 'versions' => RcModelVersionResource::collection($versions)])->header('Cache-Control', 'private, no-store');
    }

    public function sources(Request $request, RcModelTrainingSourceService $sources)
    {
        $this->enabled();

        return $this->success('Training sources fetched.', $sources->options($request->user()))->header('Cache-Control', 'private, no-store');
    }

    public function recordings(ListRcTrainingRecordingsRequest $request, RcModelDatasetService $datasets, RcModelTrainingSourceService $sources)
    {
        $this->enabled();

        $source = $sources->resolve($request->user(), $request->validated('base_model_id'));
        $query = $datasets->eligible($request->user())->whereNotIn('id', [...$source['included_ids'], ...$source['reserved_ids']])
            ->whereHas('collectionContext', fn ($q) => $q->whereNotIn('mount_id', RcMountVersion::whereIn('session_id', $source['reserved_sessions'])->select('id')));

        return $this->paginated('Reviewed RC recordings fetched.', $query->withCount('chunks')->latest('started_at')->orderByDesc('id')
            ->paginate((int) $request->validated('per_page', 10)), RcNativeRecordingResource::class)->header('Cache-Control', 'private, no-store');
    }

    public function store(TrainRcModelRequest $request, RcModelTrainingService $training)
    {
        $this->enabled();

        return $this->success('Training queued.', new RcModelVersionResource($training->request($request->user(), $request->validated())))->setStatusCode(202);
    }

    public function activate(ActivateRcModelRequest $request, RcModelRegistry $registry)
    {
        $this->enabled();

        return $this->success('Model activated for future sessions.', $registry->activate($request->user(), $request->validated()));
    }
}
