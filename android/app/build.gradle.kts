plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.jetbrains.kotlin.android)
}

val withSherpaRuntime = providers.gradleProperty("withSherpaRuntime").orNull == "true"

val prepareWebAssets by tasks.registering(org.gradle.api.tasks.Copy::class) {
    from(rootProject.projectDir.parentFile) {
        include("index.html")
        include("core/**")
    }
    into(layout.buildDirectory.dir("generated/webAssets"))
}

android {
    namespace = "ai.gamemind"
    compileSdk = 36

    defaultConfig {
        applicationId = "ai.gamemind.app"
        minSdk = 33
        targetSdk = 36
        versionCode = 2
        versionName = "0.1.1"

        // This project currently targets the user's ARM64 Android phone.
        ndk {
            abiFilters += "arm64-v8a"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlin {
        jvmToolchain(17)
    }

    if (withSherpaRuntime) {
        sourceSets.getByName("main").java.srcDir("src/sherpa/java")
    }

    sourceSets.getByName("main").assets.setSrcDirs(
        listOf(layout.buildDirectory.dir("generated/webAssets"))
    )
}

tasks.named("preBuild").configure {
    dependsOn(prepareWebAssets)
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
    // Local Arabic phonemization for Sherpa Kokoro/Nabra TTS; native Android AAR includes eSpeak data.
    implementation("com.github.csukuangfj.piper-phonemize:piper-phonemize:v1.6.1")
    if (withSherpaRuntime) {
        implementation(files("libs/sherpa-onnx-v2.0.3-arm64-static.aar"))
    }
}

/*
 * The pinned llama.cpp Android submodule contains two prompt-position accounting
 * mistakes. Keep this narrow source patch in the parent project and apply it
 * before any llamaRuntime CMake configuration/build task.
 */
val applyLlamaContextAccountingFix by tasks.registering {
    doLast {
        val nativeSource = rootProject.projectDir.parentFile.resolve(
            "llama.cpp/examples/llama.android/lib/src/main/cpp/ai_chat.cpp"
        )
        check(nativeSource.isFile) {
            "Pinned llama.cpp source is missing: ${nativeSource.absolutePath}"
        }

        val original = nativeSource.readText()
        val alreadyPatched =
            original.contains("int user_prompt_size = static_cast<int>(user_tokens.size());") &&
            original.contains("user_tokens.resize(max_batch_size);\n        user_prompt_size = static_cast<int>(user_tokens.size());") &&
            original.contains("stop_generation_position = current_position + n_predict;")
        if (alreadyPatched) return@doLast

        val oldDeclaration = "const int user_prompt_size = (int) user_tokens.size();"
        val oldResize = "user_tokens.resize(max_batch_size);"
        val oldStop = "stop_generation_position = current_position + user_prompt_size + n_predict;"
        check(
            original.windowed(oldDeclaration.length).count { it == oldDeclaration } == 1 &&
            original.windowed(oldResize.length).count { it == oldResize } == 1 &&
            original.windowed(oldStop.length).count { it == oldStop } == 1
        ) {
            "llama.cpp source differs from the pinned revision; refusing to apply an unsafe patch."
        }

        var patched = original.replace(
            oldDeclaration,
            "int user_prompt_size = static_cast<int>(user_tokens.size());"
        )
        patched = patched.replace(
            oldResize,
            oldResize + "\n        user_prompt_size = static_cast<int>(user_tokens.size());"
        )
        patched = patched.replace(
            oldStop,
            "stop_generation_position = current_position + n_predict;"
        )
        check(patched != original)
        nativeSource.writeText(patched)
    }
}

rootProject.allprojects {
    tasks.configureEach {
        if (name.startsWith("configureCMake") || name.startsWith("externalNativeBuild")) {
            dependsOn(applyLlamaContextAccountingFix)
        }
    }
}
