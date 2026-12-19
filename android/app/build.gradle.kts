plugins {
    id("com.android.application")
}

/** The web app the Android app opens (production). Invite links /?room=<code> on this host open in the app too. */
val webHost = "family-game-box.hiro2tdn.workers.dev"

android {
    // The package name is permanent once the app is on the Play Store
    namespace = "io.github.hiro2tdn.familygamebox"
    compileSdk = 36

    defaultConfig {
        applicationId = "io.github.hiro2tdn.familygamebox"
        minSdk = 24
        targetSdk = 36
        // Raise both for every upload to the Play Store (versionCode must always grow)
        versionCode = 1
        versionName = "1.0.0"
        manifestPlaceholders["webHost"] = webHost
        manifestPlaceholders["webUrl"] = "https://$webHost/"
    }

    // Upload key: only when the environment gives it (GitHub Actions secrets; see docs/dev/android.md). Without it the bundle is unsigned
    val keystore = System.getenv("ANDROID_KEYSTORE")
    signingConfigs {
        if (!keystore.isNullOrEmpty()) {
            create("upload") {
                storeFile = file(keystore)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("ANDROID_KEY_ALIAS")
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (!keystore.isNullOrEmpty()) signingConfig = signingConfigs.getByName("upload")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.5.0")
}
