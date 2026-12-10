// Templates for the Gitignore Generator. Imported only by that page so the
// list is code-split. Each body is a plain list of patterns, one per line, in
// the order Git should read them (a `!` exception must follow the pattern it
// overrides). No comments inside a body: the page writes the section headings.

export type GitignoreGroup = 'Languages' | 'Frameworks and tools' | 'Editors' | 'Operating systems' | 'Secrets';

export interface GitignoreTemplate {
  id: string;
  name: string;
  group: GitignoreGroup;
  /** Extra search terms that are not in the name. */
  keywords: string;
  body: string;
}

export const GITIGNORE_GROUPS: GitignoreGroup[] = ['Languages', 'Frameworks and tools', 'Editors', 'Operating systems', 'Secrets'];

export const GITIGNORE_TEMPLATES: GitignoreTemplate[] = [
  {
    id: 'node',
    name: 'Node',
    group: 'Languages',
    keywords: 'javascript typescript js ts npm yarn pnpm nodejs',
    body: `
node_modules/
npm-debug.log*
yarn-debug.log*
yarn-error.log*
pnpm-debug.log*
lerna-debug.log*
.npm/
.pnpm-store/
.yarn/cache
.yarn/unplugged
.yarn/build-state.yml
.yarn/install-state.gz
.pnp.*
*.tsbuildinfo
.eslintcache
coverage/
.nyc_output/
*.tgz
`,
  },
  {
    id: 'python',
    name: 'Python',
    group: 'Languages',
    keywords: 'py pip venv virtualenv pytest poetry jupyter',
    body: `
__pycache__/
*.py[cod]
*$py.class
*.so
build/
dist/
*.egg-info/
*.egg
.eggs/
wheels/
.venv/
venv/
env/
.pytest_cache/
.mypy_cache/
.ruff_cache/
.tox/
.nox/
.coverage
.coverage.*
htmlcov/
.ipynb_checkpoints/
`,
  },
  {
    id: 'java',
    name: 'Java',
    group: 'Languages',
    keywords: 'maven gradle jvm jar class spring',
    body: `
*.class
*.jar
*.war
*.ear
*.log
hs_err_pid*
replay_pid*
target/
build/
.gradle/
!gradle/wrapper/gradle-wrapper.jar
!.mvn/wrapper/maven-wrapper.jar
`,
  },
  {
    id: 'go',
    name: 'Go',
    group: 'Languages',
    keywords: 'golang',
    body: `
*.exe
*.exe~
*.dll
*.so
*.dylib
*.test
*.out
*.coverprofile
go.work
go.work.sum
`,
  },
  {
    id: 'rust',
    name: 'Rust',
    group: 'Languages',
    keywords: 'cargo crate',
    body: `
target/
**/*.rs.bk
*.pdb
`,
  },
  {
    id: 'c-cpp',
    name: 'C and C++',
    group: 'Languages',
    keywords: 'c++ cpp cmake make gcc clang object',
    body: `
*.o
*.obj
*.ko
*.elf
*.gch
*.pch
*.a
*.lib
*.la
*.lo
*.so
*.so.*
*.dylib
*.dll
*.exe
*.out
*.d
*.dSYM/
*.pdb
*.ilk
build/
cmake-build-*/
CMakeCache.txt
CMakeFiles/
cmake_install.cmake
compile_commands.json
`,
  },
  {
    id: 'dotnet',
    name: 'C# and .NET',
    group: 'Languages',
    keywords: 'csharp visual studio nuget msbuild fsharp vb',
    body: `
[Bb]in/
[Oo]bj/
[Dd]ebug/
[Rr]elease/
x64/
x86/
.vs/
*.user
*.suo
*.userosscache
*.sln.docstates
[Tt]est[Rr]esult*/
*.nupkg
*.snupkg
project.lock.json
artifacts/
_ReSharper*/
*.DotSettings.user
BenchmarkDotNet.Artifacts/
`,
  },
  {
    id: 'ruby',
    name: 'Ruby',
    group: 'Languages',
    keywords: 'gem bundler rb',
    body: `
*.gem
*.rbc
/.config
/coverage/
/InstalledFiles
/pkg/
/spec/reports/
/spec/examples.txt
/test/tmp/
/test/version_tmp/
/tmp/
/.bundle/
/vendor/bundle
/.yardoc/
/_yardoc/
/doc/
/rdoc/
.byebug_history
`,
  },
  {
    id: 'php',
    name: 'PHP',
    group: 'Languages',
    keywords: 'composer phpunit',
    body: `
/vendor/
composer.phar
.phpunit.result.cache
.phpunit.cache/
.php-cs-fixer.cache
`,
  },
  {
    id: 'swift',
    name: 'Swift and Xcode',
    group: 'Languages',
    keywords: 'ios macos objective-c cocoapods carthage spm apple',
    body: `
xcuserdata/
DerivedData/
build/
*.ipa
*.dSYM
*.dSYM.zip
*.hmap
*.moved-aside
.build/
.swiftpm/
Carthage/Build/
timeline.xctimeline
playground.xcworkspace
fastlane/report.xml
fastlane/Preview.html
fastlane/screenshots/**/*.png
fastlane/test_output
`,
  },
  {
    id: 'android',
    name: 'Kotlin and Android',
    group: 'Languages',
    keywords: 'gradle apk android studio',
    body: `
.gradle/
build/
local.properties
*.iml
captures/
.externalNativeBuild/
.cxx/
.kotlin/
*.apk
*.aab
*.ap_
*.dex
*.jks
*.keystore
`,
  },
  {
    id: 'flutter',
    name: 'Dart and Flutter',
    group: 'Languages',
    keywords: 'pub',
    body: `
.dart_tool/
.packages
.pub-cache/
.pub/
/build/
.flutter-plugins
.flutter-plugins-dependencies
**/doc/api/
app.*.symbols
app.*.map.json
/android/app/debug
/android/app/profile
/android/app/release
`,
  },
  {
    id: 'web-build',
    name: 'React, Next.js and Vite',
    group: 'Frameworks and tools',
    keywords: 'build output dist nextjs frontend vercel',
    body: `
node_modules/
dist/
dist-ssr/
build/
.next/
out/
.vite/
.cache/
*.local
.vercel/
next-env.d.ts
*.tsbuildinfo
`,
  },
  {
    id: 'django',
    name: 'Django',
    group: 'Frameworks and tools',
    keywords: 'python sqlite',
    body: `
*.log
*.pot
*.pyc
__pycache__/
local_settings.py
db.sqlite3
db.sqlite3-journal
media/
staticfiles/
`,
  },
  {
    id: 'laravel',
    name: 'Laravel',
    group: 'Frameworks and tools',
    keywords: 'php artisan homestead',
    body: `
/vendor/
/node_modules/
/public/hot
/public/storage
/public/build
/storage/*.key
/storage/pail
.env
.env.backup
.env.production
.phpunit.result.cache
/.phpunit.cache
Homestead.json
Homestead.yaml
auth.json
npm-debug.log
yarn-error.log
`,
  },
  {
    id: 'rails',
    name: 'Rails',
    group: 'Frameworks and tools',
    keywords: 'ruby on rails',
    body: `
/.bundle
/.env*
!/.env*.erb
/log/*
/tmp/*
!/log/.keep
!/tmp/.keep
/tmp/pids/*
!/tmp/pids/
!/tmp/pids/.keep
/storage/*
!/storage/.keep
/tmp/storage/*
!/tmp/storage/
!/tmp/storage/.keep
/public/assets
/config/master.key
/config/credentials/*.key
/db/*.sqlite3
/db/*.sqlite3-*
/node_modules
/vendor/bundle
/coverage/
`,
  },
  {
    id: 'terraform',
    name: 'Terraform',
    group: 'Frameworks and tools',
    keywords: 'opentofu tfstate hcl infrastructure',
    body: `
.terraform/
*.tfstate
*.tfstate.*
crash.log
crash.*.log
*.tfvars
*.tfvars.json
override.tf
override.tf.json
*_override.tf
*_override.tf.json
.terraform.tfstate.lock.info
.terraformrc
terraform.rc
`,
  },
  {
    id: 'unity',
    name: 'Unity',
    group: 'Frameworks and tools',
    keywords: 'game engine unity3d',
    body: `
/[Ll]ibrary/
/[Tt]emp/
/[Oo]bj/
/[Bb]uild/
/[Bb]uilds/
/[Ll]ogs/
/[Uu]ser[Ss]ettings/
/[Mm]emoryCaptures/
/[Rr]ecordings/
/[Aa]ssets/AssetStoreTools*
.vs/
.gradle/
ExportedObj/
.consulo/
*.csproj
*.unityproj
*.sln
*.suo
*.tmp
*.user
*.userprefs
*.pidb
*.booproj
*.svd
*.pdb
*.mdb
*.opendb
*.VC.db
*.pidb.meta
*.pdb.meta
*.mdb.meta
sysinfo.txt
*.apk
*.aab
*.unitypackage
crashlytics-build.properties
`,
  },
  {
    id: 'vscode',
    name: 'VS Code',
    group: 'Editors',
    keywords: 'visual studio code vsc',
    body: `
.vscode/*
!.vscode/settings.json
!.vscode/tasks.json
!.vscode/launch.json
!.vscode/extensions.json
!.vscode/*.code-snippets
.history/
*.vsix
`,
  },
  {
    id: 'jetbrains',
    name: 'JetBrains',
    group: 'Editors',
    keywords: 'intellij idea webstorm pycharm phpstorm goland rider clion rubymine',
    body: `
.idea/**/workspace.xml
.idea/**/tasks.xml
.idea/**/usage.statistics.xml
.idea/**/dictionaries
.idea/**/shelf
.idea/**/aws.xml
.idea/**/contentModel.xml
.idea/**/dataSources/
.idea/**/dataSources.ids
.idea/**/dataSources.local.xml
.idea/**/sqlDataSources.xml
.idea/**/dynamic.xml
.idea/**/uiDesigner.xml
.idea/**/dbnavigator.xml
.idea/httpRequests
.idea/caches/build_file_checksums.ser
.idea_modules/
*.iws
out/
cmake-build-*/
atlassian-ide-plugin.xml
`,
  },
  {
    id: 'vim',
    name: 'Vim',
    group: 'Editors',
    keywords: 'neovim nvim swap swp',
    body: `
[._]*.s[a-v][a-z]
!*.svg
[._]*.sw[a-p]
[._]s[a-rt-v][a-z]
[._]ss[a-gi-z]
[._]sw[a-p]
Session.vim
Sessionx.vim
.netrwhist
*~
tags
[._]*.un~
`,
  },
  {
    id: 'macos',
    name: 'macOS',
    group: 'Operating systems',
    keywords: 'mac osx apple ds_store finder',
    body: `
.DS_Store
.AppleDouble
.LSOverride
._*
.DocumentRevisions-V100
.fseventsd
.Spotlight-V100
.TemporaryItems
.Trashes
.VolumeIcon.icns
.com.apple.timemachine.donotpresent
.AppleDB
.AppleDesktop
Network Trash Folder
Temporary Items
.apdisk
`,
  },
  {
    id: 'windows',
    name: 'Windows',
    group: 'Operating systems',
    keywords: 'thumbs.db desktop.ini explorer',
    body: `
Thumbs.db
Thumbs.db:encryptable
ehthumbs.db
ehthumbs_vista.db
*.stackdump
[Dd]esktop.ini
$RECYCLE.BIN/
*.lnk
`,
  },
  {
    id: 'linux',
    name: 'Linux',
    group: 'Operating systems',
    keywords: 'kde trash nfs backup',
    body: `
*~
.fuse_hidden*
.directory
.Trash-*
.nfs*
`,
  },
  {
    id: 'secrets',
    name: 'dotenv and secrets',
    group: 'Secrets',
    keywords: '.env environment keys credentials pem ssh certificate password',
    body: `
.env
.env.*
!.env.example
!.env.sample
!.env.template
*.pem
*.key
*.p12
*.pfx
*.jks
*.keystore
id_rsa
id_dsa
id_ecdsa
id_ed25519
secrets.json
secrets.yml
secrets.yaml
credentials.json
.netrc
.htpasswd
`,
  },
];
