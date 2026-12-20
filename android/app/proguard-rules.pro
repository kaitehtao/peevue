# Keep source positions for Play crash reports. R8 records renamed symbols
# in the mapping packaged with this exact release bundle.
-keepattributes SourceFile,LineNumberTable

# Release excludes only the unused graphics-path .so. Fail if a UI upgrade
# introduces a reachable dependency on its native bridge.
-checkdiscard class androidx.graphics.path.** { *; }
