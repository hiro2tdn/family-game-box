// Android app for the Play Store: a Trusted Web Activity that opens the web app (https://family-game-box.hiro2tdn.workers.dev/).
// The games are not in here; they are the web app. See docs/dev/android.md.
pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "FamilyGameBox"
include(":app")
