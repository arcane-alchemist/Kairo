package college.kairo.wallet

import android.content.Intent
import android.net.Uri
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import io.privy.sdk.Privy
import io.privy.network.PrivyApiException
import kotlinx.coroutines.withTimeout
import io.privy.sdk.PrivyConfig
import io.privy.wallet.ethereum.EthereumRpcRequest
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class KairoWalletModule : Module() {
  private var client: Privy? = null

  // Only surface a stage, status and machine-readable reason. Never expose email, codes or signatures.
  private suspend fun <T> attempt(stage: String, operation: suspend () -> T): T {
    try {
      return withTimeout(45000L) { operation() }
    } catch (e: Exception) {
      val api = generateSequence<Throwable>(e) { it.cause }.filterIsInstance<PrivyApiException>().firstOrNull()
      val reason = api?.responseBody?.code?.takeIf { it.matches(Regex("[a-zA-Z_]{2,64}")) }
        ?: e.javaClass.simpleName
      throw IllegalStateException("PRIVY[$stage/${api?.statusCode ?: 0}/$reason]")
    }
  }

  override fun definition() = ModuleDefinition {
    Name("KairoWallet")
    AsyncFunction("openMetaMask") Coroutine { link: String ->
      val uri = Uri.parse(link)
      require(uri.scheme == "metamask" && uri.authority == "connect" && uri.path == "/mwp")
      require(!uri.getQueryParameter("p").isNullOrBlank() || !uri.getQueryParameter("id").isNullOrBlank())
      withContext(Dispatchers.Main) {
        val activity = requireNotNull(appContext.currentActivity)
        val request = Intent(Intent.ACTION_VIEW, uri).setPackage("io.metamask")
        if (uri.getQueryParameter("id") != null) request.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
        activity.startActivity(request)
      }
      true
    }
    AsyncFunction("sendCode") Coroutine { clientId: String, email: String ->
      val sdk = attempt("setup") { withContext(Dispatchers.Main) {
        client ?: Privy.init(
          context = requireNotNull(appContext.reactContext).applicationContext,
          config = PrivyConfig(appId = "cmvsbtgq800070hi9h9pxzcer", appClientId = clientId, logLevel = io.privy.logging.PrivyLogLevel.NONE)
        ).also { client = it }
      } }
      attempt("startup") { sdk.awaitReady() }
      attempt("delivery") { sdk.email.sendCode(email).getOrThrow() }
      true
    }
    AsyncFunction("verifyCode") Coroutine { email: String, code: String ->
      val user = attempt("verification") { requireNotNull(client).email.loginWithCode(email = email, code = code).getOrThrow() }
      val wallet = attempt("wallet") { user.embeddedEthereumWallets.firstOrNull() ?: user.createEthereumWallet().getOrThrow() }
      wallet.address
    }
    AsyncFunction("signLogin") Coroutine { address: String, message: String ->
      val wallet = requireNotNull(client?.user).embeddedEthereumWallets.first { it.address.equals(address, true) }
      require(message.startsWith("kairo.aakritigupta7227.workers.dev wants you to sign in with your Ethereum account:\n$address\n"))
      require(message.contains("\nURI: https://kairo.aakritigupta7227.workers.dev\nVersion: 1\nChain ID: 11155111\n"))
      attempt("signature") { wallet.provider.request(EthereumRpcRequest.personalSign(message, wallet.address)).getOrThrow().data }
    }
    AsyncFunction("logout") Coroutine { -> client?.logout(); Unit }
  }
}
