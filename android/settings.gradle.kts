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
        maven { url = uri("https://jitpack.io") }
    }
    versionCatalogs {
        create("libs") {
            from(files("../llama.cpp/examples/llama.android/gradle/libs.versions.toml"))
        }
    }
}

rootProject.name = "GameMindAI"
include(":app")
include(":llamaRuntime")
project(":llamaRuntime").projectDir = file("../llama.cpp/examples/llama.android/lib")
