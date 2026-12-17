# Aplicativo Android do Second Brain

Trusted Web Activity: o aplicativo abre https://seconbrain.com.br em tela cheia pelo Chrome do aparelho. Ele não tem cópia do site; cada publicação já aparece no app.

- Pacote: `br.com.seconbrain.app`
- Atalho "Falar com o SB" (toque longo no ícone): abre `/?voz=1`, já ouvindo. Sem login, volta ouvindo depois de entrar.
- Tela cheia: depende de `public/.well-known/assetlinks.json` no site, com a impressão digital da chave de assinatura. Sem ele, o app funciona com uma barra de endereço no topo.

## Chave de assinatura

Fica em `%USERPROFILE%\.second-brain-android\` (`second-brain.jks` e `key.properties`), fora do Git.
**Faça uma cópia de segurança.** Sem ela, nenhuma atualização instala por cima da versão atual: seria preciso desinstalar, e o `assetlinks.json` teria de mudar.

## Gerar e instalar

```sh
# Ícones, a partir de public/logo-s.svg (só se o logo mudar)
node apps/android/icones.cjs

# APK (Java do Android Studio)
export JAVA_HOME="C:\Program Files\Android\Android Studio\jbr"
cd apps/android && ./gradlew assembleRelease
# Resultado: %USERPROFILE%\.second-brain-android\build\outputs\apk\release\app-release.apk
adb install -r "$USERPROFILE/.second-brain-android/build/outputs/apk/release/app-release.apk"
```

A cada nova versão, aumente `versionCode` e `versionName` em `app/build.gradle`.
Não ligue `minifyEnabled`: a biblioteca do navegador procura classes pelo nome, e o app fecha ao abrir.
