Pod::Spec.new do |s|
  s.name = 'JamJadeRcRecorder'
  s.version = '1.3.0'
  s.summary = 'JamJade native motion platform adapters'
  s.description = 'iOS motion diagnostics and isolated encrypted research recording; rental calibration remains separate.'
  s.license = { :type => 'Proprietary' }
  s.author = 'JamJade'
  s.homepage = 'https://expo.dev'
  s.platforms = { :ios => '15.1' }
  s.swift_version = '5.9'
  s.source = { :path => '.' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'CoreMotion', 'CoreLocation', 'UIKit', 'Security', 'CryptoKit'
  s.source_files = '*.swift'
  s.resource_bundles = { 'JamJadeRcRecorderPrivacy' => ['PrivacyInfo.xcprivacy'] }
end
