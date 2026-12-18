package expo.modules.privatefriend

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Optional Android 7 builds omit the model and all speech access. */
class PrivateFriendModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PrivateFriend")
    AsyncFunction("status") { "unavailable" }
    AsyncFunction<Unit>("stop") { Unit }
  }
}
