Pod::Spec.new do |s|
  s.name = 'SnuggleeWifi'
  s.version = '1.0.0'
  s.summary = 'Default Wi-Fi route monitoring for Snugglee downloads'
  s.author = 'Snugglee'
  s.homepage = 'https://github.com/Anshulb-art/snugglee-live'
  s.license = { :type => 'Proprietary' }
  s.source = { :git => 'https://github.com/Anshulb-art/snugglee-live.git' }
  s.platform = :ios, '16.4'
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Network'
  s.source_files = '*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
