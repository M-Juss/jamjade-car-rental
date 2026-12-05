#!/bin/sh
set -eu
module_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
output_path="${TMPDIR:-/tmp}/jamjade-ios-native-tests-$$"
xcrun swiftc "$module_dir/ios/MotionCheckClock.swift" "$module_dir/ios/MotionCheckDuration.swift" \
  "$module_dir/ios/MotionCheckStatistics.swift" "$module_dir/ios/GpsCheckStatistics.swift" \
  "$module_dir/ios/IosRecordingProtocol.swift" "$module_dir/ios/IosRecordingFrames.swift" \
  "$module_dir/ios/IosResearchTransfer.swift" "$module_dir/ios/IosResearchPreflight.swift" \
  "$module_dir/ios/IosRecordingKey.swift" "$module_dir/ios/IosRecordingStore.swift" \
  "$module_dir/ios/IosCanonicalMotion.swift" "$module_dir/ios/IosDriveMotionPipeline.swift" \
  "$module_dir/ios/IosMotionQueue.swift" "$module_dir/ios/IosMotionUploader.swift" \
  "$module_dir/ios-tests/MotionQueueTests.swift" \
  "$module_dir/ios-tests/RecordingTests.swift" "$module_dir/ios-tests/SharedPipelineTests.swift" "$module_dir/ios-tests/main.swift" -o "$output_path"
"$output_path" "$module_dir/android/src/test/resources/drive-pipeline-parity.json"
