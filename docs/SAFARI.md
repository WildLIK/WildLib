# WildLib Safari 0.1.0 — development beta

Отдельный эксперимент для установленной ASoftware iOS 26. Сборка использует официальное средство Apple для упаковки WebExtensions и Xcode на macOS Intel runner в GitHub Actions. Платная учётная запись Apple Developer для компиляции не используется.

## Артефакт

В Actions → WildLib Safari beta → успешный запуск → Artifacts находится ZIP с WildLib-Safari-0.1.0-unsigned.ipa. Это неподписанная сборка для разработки, не готовое приложение для обычного iPhone и не релиз App Store.

Сборку можно проверить в ASoftware штатной функцией установки собственных IPA. Перед установкой сохраните состояние виртуальной машины. Запуск приложения и появление Safari-расширения в настройках iOS пока не подтверждены. Если система не принимает пакет или не регистрирует расширение, не считайте тест успешным.

## Возможности

Общий код с WildLib Mobile: ранобэ (EPUB/TXT), манга (CBZ), выбор диапазона и переводчика. Те же пределы памяти и отсутствие фоновой загрузки. Скачивание аниме не реализовано.

## Сборка

На macOS с Xcode: bash scripts/build-safari.sh. На Windows: node scripts/build-mobile.cjs --safari создаёт только ресурсы WebExtension, а не IPA. Автотесты npm test и tests/mobile.cjs проверяют JavaScript; фактическое поведение Safari и iOS требует отдельного теста.
