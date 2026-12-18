Pod::Spec.new do |s|
  s.name           = 'PrivateFriend'
  s.version        = '1.0.0'
  s.summary        = 'On-device conversation and speech for Snugglee'
  s.license        = { :type => 'Proprietary' }
  s.author         = 'Snugglee'
  s.homepage       = 'https://github.com/Anshulb-art/snugglee-live'
  s.source         = { :git => s.homepage + '.git' }
  s.platform       = :ios, '16.4'
  s.swift_version  = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'AVFoundation', 'Speech'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files   = '**/*.swift'
end
