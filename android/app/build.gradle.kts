plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.jetbrains.kotlin.android)
}

android {
    namespace = "ai.gamemind"
    compileSdk = 36

    defaultConfig {
        applicationId = "ai.gamemind.app"
        minSdk = 33
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlin {
        jvmToolchain(17)
    }

    sourceSets.getByName("main").assets.apply {
        setSrcDirs(listOf("../../"))
        include("index.html", "core/**")
    }
}

dependencies {
    implementation(project(":llamaRuntime"))
    implementation(libs.androidx.activity)
    implementation(libs.androidx.core.ktx)
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.9.4")
    // Bundled Latin-script OCR; Arabic ONNX files are metadata-checked before backend integration.
    implementation("com.google.mlkit:text-recognition:16.0.1")
    implementation("com.microsoft.onnxruntime:onnxruntime-android:1.21.1")
    // PaddleOCR Android SDK preprocessing and DB post-processing.
    implementation("com.quickbirdstudios:opencv:4.5.3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    // Pure-Java BZip2/TAR reader for the verified offline Arabic eSpeak phoneme data.
    implementation("org.apache.commons:commons-compress:1.27.1")
}
