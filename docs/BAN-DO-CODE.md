# Bản đồ code My Home

> File này TỰ TẠO bằng `npm run map` (scripts/ban-do-code.mjs), đừng sửa tay. Tra mục 1 để biết mở file nào, rồi tìm tên file ở mục 2 để xem hàm và test liên quan.

## 1. Muốn sửa gì thì mở file nào

| Việc | File (chỗ vào chính trước) |
|---|---|
| Khung app, menu Tài khoản, chuyển trang | `src/main.js`, `account-menu.js`, `account-display.js` |
| Đăng nhập, tài khoản con, Guest | `auth.js`, `src/firebase.js`, `managed-accounts.js`, `functions/index.js` |
| Quyền của từng vai | `docs/PHAN-QUYEN.md`, `firestore.rules`, `storage.rules`, `access-policy.js` |
| Hạn mức User / Guest (thẻ, tra cứu, AI, phút Phòng tập) | `trial-usage.js`, `practice-time.js` |
| Phòng khách: lịch, thẻ buổi học, Deadline, Ghi chú | `living-room.js`, `calendar-data.js`, `calendar-store.js`, `notes-store.js` |
| Lịch HIU (đọc thời khoá biểu) | `src/hiu/collector.js`, `hiu-import.js`, `library-link.js` |
| Học kỳ, tuần học | `src/data/semester-calendar.js`, `semester-calendar.js` |
| Sự kiện và phiếu điểm rèn luyện | `living-room.js`, `drl-events.js`, `drl-events-store.js`, `drl-marks-store.js`, `src/data/drl-criteria.js` |
| Quét và nhập sự kiện ĐRL (sổ ~/MyHome/Điểm rèn luyện) | `drl-book.js`, `drl-import.js`, `drl-scan.js`, `drl-dedupe.js`, `chrome-extension/drl.js`, `src-tauri/src/drl.rs`, `src/data/drl-clubs.js` |
| Thư viện: học phần, giảng viên, buổi học, link | `library.js`, `curriculum-store.js`, `lesson-plans.js`, `library-resource-access.js`, `course-order.js` |
| Sách dịch | `translated-books.js`, `translated-books-data.js` |
| Ghi âm bài giảng | `lecture-recorder.js` |
| Soạn bài (Nội dung → Chuẩn hoá → Câu hỏi) | `lesson-builder-dialog.js`, `lesson-builder.js`, `md-view.js`, `src-tauri/src/lesson.rs`, `src-tauri/src/drive.rs` |
| Kho Obsidian | `obsidian-vault.js`, `obsidian-dialog.js`, `src-tauri/src/vault.rs` |
| Phòng học: cây bộ thẻ, màn học thẻ | `study-room.js`, `anki-cards.js`, `anki-view.js`, `deck-flags.js`, `card-hiding.js` |
| Lịch ôn thẻ (Lại / Khó / Được / Dễ) | `anki-scheduler.js` |
| Sửa thẻ, đề xuất và duyệt thẻ, lưu bộ thẻ | `anki-editor.js`, `anki-store.js`, `anki-format.js`, `anki-image.js` |
| Nút Copy, Dịch, Đọc, Hướng dẫn, hỏi AI ở thẻ | `card-tools.js`, `card-guide.js`, `ai-ask.js`, `chrome-extension/background.js` |
| Giữ lửa, quà | `study-fire.js`, `functions/src/fire-rules.js`, `critters.js` |
| Bảng xếp hạng | `functions/src/leaderboard-job.js`, `functions/src/fire-rules.js`, `study-proof.js`, `leaderboard.js` |
| Chống gian lận, khoá 24 giờ | `study-guard.js`, `study-room.js` |
| Giờ học, lịch sử học | `study-time.js`, `study-today.js`, `account-menu.js` |
| Phòng tập: chọn bài, làm bài, tính nhẩm | `practice-room.js`, `practice-quiz.js`, `practice-math.js` |
| Phòng tập: soạn câu hỏi (Admin), gói câu hỏi | `practice-admin.js`, `practice-store.js`, `practice-packs.js`, `functions/src/practice-pack-strip.js`, `practice-questions.js` |
| Phòng tập: đáp án qua máy chủ (gói không có đáp án) | `practice-answers.js`, `functions/src/practice-answers.js`, `functions/src/practice-pack-job.js`, `functions/index.js` |
| Phòng tập: đề xuất sửa câu và duyệt | `practice-proposals.js`, `practice-store.js` |
| Thi đấu | `practice-battle.js`, `battle-rules.js`, `functions/src/battle-cleanup.js` |
| Tra cứu ⌘K | `search-palette.js`, `card-search.js`, `src-tauri/src/search.rs` |
| Quản trị người dùng, lượt đọc Firebase | `admin-users.js`, `read-meter.js`, `read-usage-view.js` |
| Sao lưu / khôi phục dữ liệu | `data-backup.js`, `backup-merge.js`, `backup-dialog.js` |
| Màu, font, nút, hiệu ứng | `docs/DESIGN.md`, `src/styles.css`, `hover-text.js`, `src/components/icons.js` |
| App Mac: lệnh Rust, bảo vệ CSP | `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`, `tauri-app.js` |
| Tiện ích Chrome | `chrome-extension/manifest.json`, `chrome-extension/popup.js`, `chrome-extension/background.js`, `scripts/build-extension.mjs` |
| Số phiên bản, nhật ký bản | `src/data/changelog.js`, `package.json`, `app-info.js`, `docs/nhat-ky-phat-trien.md` |

Tên file không ghi thư mục là nằm trong `src/modules/`.

## 2. Từng file

### Khung app và dữ liệu

**src/components/icons.js**: Bộ icon SVG dùng chung: icon(tên, cỡ).
- Export: icon
- Dùng ở: main.js, anatomy-books.js, anki-editor.js, anki-overview.js, lesson-builder-dialog.js, library.js, living-room.js, practice-admin.js và 5 file khác

**src/data/changelog.js**: Nhật ký phiên bản My Home — mới nhất ở đầu. Mỗi lần thêm/sửa tính năng, ghi thêm vào phiên bản đang phát triển.
- Export: CHANGELOG, CURRENT_VERSION
- Dùng ở: main.js, data-backup.js
- Test: app-info

**src/data/drl-clubs.js**: Bản công khai: chỉ có phần vỏ, nội dung thật (dữ liệu của anh Hoàng) giữ ở repo riêng.
- Export: DRL_SEED_CLUBS
- Dùng ở: drl-book.js

**src/data/drl-criteria.js**: Bản công khai: chỉ có phần vỏ, nội dung thật (dữ liệu của anh Hoàng) giữ ở repo riêng.
- Export: DRL_FORM
- Dùng ở: drl-events.js

**src/data/mock-data.js**: Bản công khai: chỉ có phần vỏ, nội dung thật (dữ liệu của anh Hoàng) giữ ở repo riêng.
- Export: libraryData
- Dùng ở: curriculum-store.js

**src/data/semester-calendar.js**: Bản công khai: chỉ có phần vỏ, nội dung thật (dữ liệu của anh Hoàng) giữ ở repo riêng.
- Export: SEMESTER_DATES
- Dùng ở: drl-events.js, semester-calendar.js

**src/firebase.js**: Khởi tạo Firebase (Auth, Firestore, Storage, App Check), phiên tài khoản con / Guest, chế độ emulator.
- Export: signInResolver, onAppCheckFailure, AUTH_REDIRECT_KEY, warmUpSignIn, rootFirestore, auth, db, functions, activateManagedFirebaseSession, activateGuestFirebaseSession, isGuestFirebaseSession, returnToParentFirebaseSession, clearManagedFirebaseSessions, managedSessionDepth, storageObjectUrl, currentStorage, isLocalEmulator, firebaseProjectId
- Dùng ở: main.js, admin-users.js, anki-store.js, auth.js, backup-dialog.js, calendar-store.js, card-guide.js, class-roster.js và 28 file khác
- Test: account-switcher, guest-visit-speed, local-emulator, managed-accounts, page-speed

**src/hiu/collector.js**: Đoạn mã chạy BÊN TRONG trang student.hiu.vn: tiện ích MyHome (menu Cập nhật TKB) chèn vào trang, sau hiu-shim.js. scripts/build-extension.mjs bọc file này trong…
- Test: hiu-collector

**src/main.js**: Khung app: thanh đầu trang, chuyển trang, menu Tài khoản, mục Thông tin, thông báo lỗi chung.
- Test: account-menu, account-switcher, app-info, auth-multi-account, calendar-data, data-backup, gmail-only, guest-visit-speed và 12 file khác

### Phân hệ (src/modules)

**src/modules/access-policy.js**: Luật vai trò và quyền dùng chung (Admin, Mod, Member, User): ai làm được gì, hồ sơ mới khi đăng kí Google, escapeHtml.
- Export: ROLES, STATUSES, ACCOUNT_TYPES, TITLE_CODES, TITLE_OPTIONS, PERMISSIONS, SCOPE_TYPES, BOOTSTRAP_EMAIL, hasActivePermission, grantApplies, canContributeResources, canManageResource, normalizeProfile, isActiveMember, isAdmin, canManageUser, canChangeUserRoleOrStatus, canReadSharedResource, canUpdateSharedResource, escapeHtml, GMAIL_ONLY_MESSAGE, isGmailAddress, createProfileFromGoogleUser
- Dùng ở: main.js, account-menu.js, admin-users.js, anatomy-books.js, app-info.js, ask-confirm.js, auth.js, backup-dialog.js và 20 file khác
- Test: access-grants, admin-users-dashboard, gmail-only, managed-accounts-emulator.integration, user-database-environments

**src/modules/account-display.js**: Cách hiển thị tài khoản trong menu: chữ trên avatar và dòng "Loại · mail".
- Export: ACCOUNT_TYPE_ORDER, ACCOUNT_TYPE_LABELS, accountInitial, testAccountName, accountSubtitle
- Dùng ở: main.js, account-menu.js, auth.js, data-backup.js, library.js, living-room.js
- Test: account-switcher, living-room-greeting

**src/modules/account-menu.js**: Menu Tài khoản thu gọn (0.5.75): mở menu chỉ thấy tên + loại tài khoản; bấm vào đó mới hiện 3 mục Tài khoản (Admin: chuyển loại;
- Export: dayKeyOf, formatDuration, accountSection, accountInfoMarkup, todayStudy, todayLine, studyHistoryMarkup, presenceLine
- Dùng ở: main.js, admin-users.js
- Test: account-menu

**src/modules/admin-users.js**: Trang Quản trị người dùng (Admin): danh sách tài khoản, đổi vai / trạng thái / chức danh, tặng quà, thống kê từng người.
- Export: accountTitle, titleCodeFor, titleChoices, summarizeAdminUsers, filterAdminUsers, studyTimeLine, mergeStudyYears, buildAdminUserUpdate, buildManagedTitleUpdate, renderAdminUsers, mountAdminUsers, summaryMarkup, leavesDrlRanking, needsConfirmation, readsLine, classRowMarkup
- Dùng ở: main.js
- Test: admin-users-dashboard, study-fire, study-time, user-database-environments

**src/modules/ai-ask.js**: Dãy nút hỏi AI ở màn thẻ Phòng học: gửi nội dung thẻ kèm lời dặn cho Gemini, Claude, Perplexity, DeepSeek, ChatGPT, Grok.
- Export: AI_SITES, AI_PROMPT, AI_PROMPT_MCQ, DEFAULT_PROMPTS, buildAiContent, composeAiMessage, buildAiMessage, aiButtons, webUrl, EXTENSION_ID, askExtension, askAi
- Dùng ở: study-room.js
- Test: ai-ask

**src/modules/anatomy-books.js**: Sách giải phẫu (0.7.57): ô "Sách giải phẫu" ở Thư viện mở kệ sách PDF tiếng Việt (bìa + tên), mỗi cuốn có nút Xem online (trình xem Google Drive ngay trong web) và Tải…
- Export: ANATOMY_BOOKS, drivePreviewUrl, driveDownloadUrl, openAnatomyBooks, closeAnatomyBooks
- Dùng ở: library.js

**src/modules/anki-cache.js**: Kho nhỏ trên máy (IndexedDB) để không tải lại bộ thẻ và ảnh đã có — tiết kiệm lượt đọc Firebase. Trình duyệt chặn IndexedDB (chế độ riêng tư…) thì chỉ nhớ trong phiên.
- Export: cacheGet, cacheSet, cacheSave, cacheDelete
- Dùng ở: anki-store.js, lesson-builder-dialog.js, practice-store.js
- Test: anki-cache-save

**src/modules/anki-cards.js**: Ba dạng thẻ của Anki trên web: trắc nghiệm 5 lựa chọn, thẻ lật, che ảnh.
- Export: ANKI_EDITOR_ROLES, ANKI_STUDY_ROLES, PREVIEW_ITEMS, PREVIEW_SEARCH_CARDS, isPreviewRole, canEditAnki, canStudyAnki, canProposeAnki, canReviewAnki, canDeleteAnki, CARD_TYPES, CARD_TYPE_LABELS, MCQ_CHOICES, MIN_MCQ_CHOICES, filledChoices, isTrueFalseCard, CHOICE_LETTERS, MAX_TEXT, newId, deckIdFor, progressGroupFor, swapEntries, movedDeckVersion, emptyCard, normalizeCard, validateCard, cardItems, deckItemIds, deckPreview, resolveItem, choiceOrder, cardPreview, cardImages, pasteImageSlots, pasteImageField, pasteImageTarget, cardEditFields, applyCardFields, applyCardEdits, cardChanges, moveCard, questionOnlyCard, searchKey, searchCards, TEMPLATE_GAP, DEFAULT_TEMPLATES, cleanTemplates, templateFromCard, applyTemplate
- Dùng ở: ai-ask.js, anki-editor.js, anki-overview.js, anki-store.js, anki-view.js, card-search.js, card-tools.js, data-backup.js và 13 file khác
- Test: anki-cards, anki-format, anki-move-deck, card-paste-image, class-roster, lesson-builder-questions, lesson-builder, obsidian-vault và 2 file khác

**src/modules/anki-editor.js**: Trình soạn bộ thẻ của một buổi học (Admin/Mod), mở từ nút Anki trong Thư viện. Ba dạng: trắc nghiệm 5 lựa chọn, thẻ lật, che ảnh.
- Export: openAnkiEditor
- Test: anki-cards

**src/modules/anki-format.js**: Định dạng chữ trong thẻ Anki: in đậm, nghiêng, gạch chân, gạch ngang, tô sáng.
- Export: FORMATS, formatToolbar, formatEscaped, stripFormat, toggleFormat, indentLines, fitTextarea, fitTextareas, attachRichFields
- Dùng ở: anki-cards.js, anki-editor.js, anki-view.js, card-search.js, study-room.js
- Test: anki-format

**src/modules/anki-image.js**: Nén ảnh ngay trên trình duyệt trước khi lưu: cạnh dài tối đa 1200px, WebP, cố gắng dưới 200 KB.
- Export: MAX_IMAGE_SIDE, TARGET_BYTES, MAX_BYTES, dataUrlBytes, fitSize, SHARP_IMAGE, compressImage, clipboardImageFile
- Dùng ở: anki-editor.js, practice-admin.js, study-room.js, translated-books.js
- Test: card-paste-image, practice-questions

**src/modules/anki-overview.js**: Xem tổng quan bộ thẻ (Member trở lên, mở từ nút cài đặt ở trang Bộ thẻ trong Phòng học).
- Export: overviewEntries, overviewListHtml, openDeckOverview
- Dùng ở: study-room.js
- Test: deck-settings

**src/modules/anki-scheduler.js**: Lịch ôn kiểu Anki (SM-2), chạy hoàn toàn trên trình duyệt — không cần máy chủ.
- Export: RATINGS, LEARN_AHEAD, dateKey, startOfDay, endOfDay, answerItem, formatInterval, previewIntervals, isDueLearning, isDueReview, countDeck, buildQueue, nextQueueItem
- Dùng ở: study-room.js
- Test: anki-scheduler

**src/modules/anki-store.js**: Dữ liệu Anki trên Firestore — thiết kế để tốn ít lượt đọc/ghi: shared/ankiIndex                    — mục lục mọi bộ thẻ (1 lượt đọc cho cả Thư viện / Phòng học)…
- Export: subscribeAnkiIndex, loadAnkiIndex, loadDeck, loadPreview, loadSearchDecks, syncPreviews, loadDeckForEdit, HISTORY_ACTIONS, saveDeck, HISTORY_KEEP, trimDeckHistory, saveCardAids, renameDeck, uploadImage, loadImage, loadProgress, saveProgress, resetProgress, loadLevelPrefs, saveLevelPrefs, loadActivity, addActivity, saveStudyTime, loadCompletions, addCompletion, proposalIdFor, loadMyCardEdits, proposeCardEdit, subscribePendingProposals, saveDeckCard, removeDeckCard, loadHiddenCards, setHiddenCard, deleteProposalId, requestCardDelete, reviewProposal, listDeckHistory, restoreDeckVersion, moveDeck, moveDecks, loadTemplates, saveTemplates, subscribeDeckFlags, saveDeckFlags, loadDeckTags, saveDeckTag, canEditAnki, canStudyAnki
- Dùng ở: main.js, anki-editor.js, anki-view.js, deck-tools.js, lesson-builder-dialog.js, library.js, living-room.js, obsidian-dialog.js và 3 file khác
- Test: account-menu, anki-cards, anki-move-deck, card-hiding, class-roster, search-palette

**src/modules/anki-view.js**: Phần hiển thị dùng chung cho trình soạn và màn hình học Anki. Firebase chỉ được nạp khi cần ảnh, để phần vẽ kiểm thử được không cần Firebase.
- Export: TYPE_SHORT, escapeText, mathText, splitNumbered, richText, LEVELS, cardLabel, cardLevel, deckLevelMap, setLabelLevel, defaultLevels, activeLevels, filterByLevel, splitVerdicts, explainParts, composeExplain, explanationText, imageTag, hydrateImages, maskStyle, occlusionStage, cardDetail
- Dùng ở: anki-editor.js, anki-overview.js, anki-store.js, card-guide.js, deck-tools.js, lesson-builder-dialog.js, lesson-builder.js, search-palette.js và 1 file khác
- Test: anki-format, card-paste-image, class-roster, deck-settings, lesson-builder-flow, lesson-builder-questions, md-view

**src/modules/app-info.js**: Mục "Thông tin" trong menu tài khoản: danh sách phiên bản, bấm vào để xem nội dung cập nhật. Nhật ký phiên bản (~100 KB) KHÔNG nạp lúc mở trang: main.js tải sau khi…
- Export: CHANGE_GROUPS, STATUS_LABELS, formatVersionDate, buildLabel, renderAppInfo, renderLatestInfo
- Dùng ở: main.js
- Test: account-menu, app-info

**src/modules/ask-confirm.js**: Hộp hỏi xác nhận vẽ ngay trong trang. App Mac (Tauri) không hiện được window.confirm: nó trả "Không" ngay, làm nút như Chạy DataLab lại im lặng dừng ("Xong sau 00:00").
- Export: askConfirm
- Dùng ở: anki-editor.js, deck-tools.js, lecture-recorder.js, lesson-builder-dialog.js, practice-admin.js, study-room.js, translated-books.js

**src/modules/auth.js**: Đăng nhập, đăng xuất, chuyển sang tài khoản con. Chưa đăng nhập thì là Guest (hộp đăng nhập ở guest-login.js).
- Export: takeLoginNotice, getSession, onSessionChanged, authenticate, switchManagedAccount, returnToParentAccount, hasParentSession, getRootAccount, switchToAccountType, endSession, renderAccountStatus
- Dùng ở: main.js, admin-users.js, guest-login.js, resource-submissions.js
- Test: account-switcher, auth-multi-account, firebase-cloud, gmail-only, guest-visit-speed, local-emulator, tauri-app, user-database-environments

**src/modules/backup-dialog.js**: Hộp thoại Sao lưu / Khôi phục dữ liệu (Admin gốc).
- Export: openBackupDialog
- Dùng ở: main.js

**src/modules/backup-merge.js**: Gộp dữ liệu sao lưu vào dữ liệu đang có — chỉ thêm/cập nhật, không bao giờ xoá. Không phụ thuộc Firebase để kiểm thử được.
- Export: BACKUP_KIND, BACKUP_FORMAT, mergeLinks, mergeProfiles, mergeEvents, mergePlans, mergeLessons, mergeTitles, mergeAnkiDecks, validateBackup, summarizeBackup, mergeFlags, mergeCustomItems, mergeDeadlineEdits, mergeLessonEdits, mergeAnkiProgress, mergeAnkiActivity
- Dùng ở: data-backup.js
- Test: account-menu, data-backup, study-time

**src/modules/battle-rules.js**: Thi đấu ở Phòng tập (anh chốt 2026-12-10): luật chơi, không phụ thuộc Firebase để kiểm thử được.
- Export: BATTLE_SIZE, BATTLE_SECONDS, BATTLE_REVEAL_MS, NAME_MAX, battleCode, isBattleCode, playerId, cleanName, answerPoints, battleQuestions, withAnswers, publicQuestions, battleBoard, allAnswered
- Dùng ở: practice-battle.js, practice-quiz.js
- Test: battle-rules

**src/modules/calendar-data.js**: Dữ liệu lịch cho Phòng khách (thuần JS, không phụ thuộc Firebase để test được). Lịch chung: lưới tháng bắt đầu Thứ 2 + ngày lễ Việt Nam + sự kiện Admin thêm.
- Export: toIsoDate, fromIsoDate, WEEKDAY_HEADERS, monthGrid, vnHolidays, parseHiuTimetable, hiuScanStart, hiuScanEnd, mergeTimetable, lessonsOn, eventsOn, upcomingExams, sessionOf, CUSTOM_TYPES, lessonKind, daySessionMarks, cleanCourseName, shortCourseName, dayCourseNames, LESSON_TYPE_LABELS, slotKey, deadlineKey, upcomingDeadlines, lessonOrdinals, scanAgoText, LESSON_FIELDS, pickLesson, lessonEditKey, lessonChanges, applyLessonEdits
- Dùng ở: hiu-import.js, library.js, living-room.js, read-usage-view.js
- Test: calendar-data, hiu-collector, lesson-builder

**src/modules/calendar-store.js**: Lưu trữ lịch trên Firestore. shared/calendarEvents          — sự kiện lịch chung do Admin thêm (ai cũng đọc được).
- Export: subscribeCommonEvents, addCommonEvent, removeCommonEvent, subscribePersonalTimetable, savePersonalTimetable, subscribeLessonTitles, saveLessonTitle, subscribeStarredLessons, setLessonStarred, subscribeCustomItems, saveCustomItem, removeCustomItem, subscribeDeadlineEdits, saveDeadlineEdit, subscribeLessonEdits, saveLessonEdit
- Dùng ở: library.js, living-room.js
- Test: calendar-data

**src/modules/card-guide.js**: Nút Dịch và Hướng dẫn ở Phòng học: hiện ngay trên thẻ chính (0.5.70). Dịch: xen kẽ từng đoạn gốc–dịch, mỗi lựa chọn kèm bản dịch + gợi ý;
- Export: GUIDE_ROLES, canUseGuide, AID_VERSION, aidDocId, cardHash, aidFits, aidView, fetchAid, guideErrorMessage, interleaveRows, translatedParts, guideBox
- Dùng ở: lesson-builder.js, study-room.js
- Test: card-guide, lesson-builder-questions

**src/modules/card-hiding.js**: Ẩn / Xoá thẻ của riêng từng người khi học (anh chốt 2026-12-14, 0.6.71). Ẩn: thẻ biến mất khỏi bộ thẻ của người đó, hiện lại được ở Cài đặt bộ thẻ.
- Export: cardIdOf, withoutHidden, hiddenCount, dropCardFromQueue, STUDY_SHORTCUTS
- Dùng ở: study-room.js
- Test: card-hiding

**src/modules/card-search.js**: Tìm trong các bộ thẻ người dùng đọc được: nhóm theo bộ, có đoạn trích để tô chỗ khớp. Không phụ thuộc Firebase để kiểm thử được.
- Export: splitMatch, highlightHtml, searchDecks, searchableEntries
- Dùng ở: anki-store.js, search-palette.js
- Test: search-palette

**src/modules/card-tools.js**: Ba nút Copy · Dịch · Đọc nằm trước dãy logo AI ở màn thẻ Phòng học (mọi vai dùng được, không tính lượt).
- Export: CARD_TOOLS, cardToolButtons, plainText, cardCopyText, cardSpeechText, isVietnamese, VIETNAMESE_SHARE, vietnameseShare, isVietnameseText, cardLanguage, translatableFields, translateTarget, TranslateError, googleBlockedUntil, clearGoogleBlock, waitText, chunkText, myMemoryWait, splitSentences, splitClauses, protectBlanks, restoreBlanks, translateErrorMessage, translationLayout, assembleTranslation, translateCard, canSpeak, speechChunks, ttsUrl, speak, stopSpeaking, copyToClipboard
- Dùng ở: card-guide.js, lesson-builder.js, library.js, study-room.js
- Test: card-guide, card-tools

**src/modules/class-roster.js**: Lớp học (0.7.57): phần bấm của Thư viện và nút Học ngay của Phòng học chỉ mở cho User/Member được Admin tick thuộc lớp (mặc định K25-KP2).
- Export: DEFAULT_CLASS_NAME, CLASS_ROUTES, needsClass, isGuestRole, classNameOf, classBlocked, libraryLocked, classLockedMessage, classLockedPageHtml, resetClassAccess, classState, loadClassAccess
- Dùng ở: main.js, admin-users.js, library.js, study-room.js
- Test: class-roster

**src/modules/cloud-store.js**: Tạo ref mỗi lần dùng để luôn đi theo phiên đang hoạt động (tài khoản con / Guest có database riêng). Link được chia ba tài liệu theo quyền (xem…
- Export: publicLecturerNames, subscribeSharedLibrary, subscribeLecturerProfiles, updateDriveLinks, updateLecturerProfiles, migrateLocalLibraryIfEmpty
- Dùng ở: data-backup.js, lesson-builder-dialog.js, library.js, living-room.js, study-room.js
- Test: account-switcher, firebase-cloud, lecturer-public-names, library-resource-access

**src/modules/course-order.js**: Thứ tự học phần trong từng học kỳ (anh chốt 2026-11-26). Nhấp giữ thẻ học phần ở Chương trình đào tạo rồi kéo tới chỗ muốn đặt; chỉ đổi trong cùng học kỳ.
- Export: SORT_ROLES, canSortCourses, sortsShared, setSharedOrder, setPersonalOrder, usePersonalOrder, sharedOrder, personalOrder, hasPersonalOrder, orderFor, orderCourses, applyCourseOrder, markOriginalIndex, moveItem
- Dùng ở: curriculum-store.js, library.js
- Test: course-order

**src/modules/critters.js**: Quà Admin tặng (0.5.86): còn hạn thì gắn emoji lên nút trên thanh đầu trang, đứng yên (anh Hoàng chốt 2026-11-24: bỏ hoạt ảnh bay, dùng emoji mặc định ở góc nút).
- Export: giftValueText, crittersFor, syncCritters
- Dùng ở: main.js
- Test: study-fire

**src/modules/curriculum-store.js**: Chương trình đào tạo (học kỳ, học phần, tín chỉ, giảng viên) lưu ở Firestore: shared/curriculum. - Ai cũng đọc được; chỉ Admin ghi (Firestore Rules).
- Export: CURRICULUM_EVENT, CURRICULUM_VERSION, libraryData, curriculumSource, isValidCurriculum, applyCurriculum, startCurriculumSync, withBundledAdditions, ensureCurriculumSeeded, withTimetableLecturers, saveTimetableLecturers, startCourseOrderSync, watchPersonalCourseOrder, saveCourseOrder, clearPersonalCourseOrder, applyCourseOrderLocally
- Dùng ở: main.js, data-backup.js, library.js, living-room.js, obsidian-dialog.js, search-palette.js, study-room.js

**src/modules/data-backup.js**: Sao lưu / khôi phục dữ liệu chung (chỉ Admin gốc): link tài liệu, giảng viên, chương trình học, sự kiện lịch chung, danh sách buổi học, bộ thẻ Anki (kèm ảnh), và của…
- Export: exportBackup, importBackup, summarizeBackup, validateBackup
- Dùng ở: backup-dialog.js
- Test: data-backup

**src/modules/debug-timing.js**: Chế độ gỡ lỗi tốc độ: mở web với ?debug=1 thì góc dưới màn hình hiện các mốc thời gian (ms) và lỗi, để chụp lại trên điện thoại. Không có ?debug=1 thì không làm gì.
- Export: debugMark
- Dùng ở: main.js, living-room.js
- Test: guest-visit-speed

**src/modules/deck-flags.js**: Quan trọng / Tạm dừng / Ẩn cho cây Bộ thẻ (Phòng học), anh chốt 2026-11-25.
- Export: FLAG_KEYS, FLAG_LABELS, effectiveFlags, deckCounts, hiddenRoots, parentTrail, toggleFlag, DECK_TAGS, deckTag, setDeckTag
- Dùng ở: lesson-builder-dialog.js, study-room.js
- Test: deck-flags

**src/modules/deck-tools.js**: Việc trên cả bộ thẻ trong Soạn bài › Câu hỏi (Admin, app Mac): Lịch sử bộ thẻ + Khôi phục. 0.7.53: chuyển từ khung sửa bộ thẻ cũ (anki-editor.js) sang, khi nút Anki chỉ…
- Export: historyRow, openDeckHistory
- Dùng ở: lesson-builder-dialog.js

**src/modules/drl-book.js**: Sổ ĐRL trên máy + toàn bộ nút "Cập nhật" sự kiện ĐRL (app Mac, Admin). Anh chốt 2026-12-25: 1. Bấm Cập nhật (Phòng khách › Sự kiện). 2.
- Export: BOOK_VERSION, WAIT_STEP_MS, WAIT_LIMIT_MS, newBook, STATUS_WORDS, vnTimeText, vnTimeSeconds, postToFile, postFromFile, parseBook, bookText, activeClubs, scanJob, encodeJob, addPosts, isRecapOrSupport, countsAsDrl, clubPosts, clubDrlTotals, clubPostsView, postHeadline, nextStt, checkClubs, fillFromScan, seedBook, fillBareFromScans, checkDrl, updateDrl, openClubList
- Dùng ở: living-room.js

**src/modules/drl-dedupe.js**: So trùng bài quét ĐRL bằng script (không tốn token), anh chốt 2026-12-16: • KHÔNG so link (cùng một bài mà mỗi lần quét link có thể khác).
- Export: SAME_RATIO, STORED_TEXT, POST_STATUS, normalizeText, titleOf, titleSimilar, contentRatio, factsOf, compactPost, matchPost
- Dùng ở: drl-book.js, drl-import.js

**src/modules/drl-events-store.js**: Cơ sở dữ liệu sự kiện ĐRL (thay trang "Sự kiện ĐRL" của sheet, chốt 2026-12-11): drlEvents/{khoá sự kiện} { key, club, stt, link, postedAt, postedTime, scannedAt,…
- Export: fetchDrlEvents, saveDrlEvents, updateDrlEvent, fetchDrlPosts, fetchDrlImports, drlRemoteStore
- Dùng ở: drl-events.js, living-room.js

**src/modules/drl-events.js**: Sự kiện điểm rèn luyện (ĐRL): gom bài trùng, xếp Sắp / Đang / Đã kết thúc, tính điểm phiếu ĐRL. Dữ liệu lấy từ Firestore drlEvents (drl-events-store.js) từ 2026-12-11…
- Export: isoFromVnDate, shortTitle, summaryText, pointsLabel, isRepost, crossClubMatch, hasDrl, similarTitle, groupEvents, SOON_DAYS, daysUntil, withStatus, upcomingDrlEvents, EVENT_FIELDS, plainLetters, toItem, drlEventSections, drlNeedsFilling, drlEventsOn, drlEventsForDay, firstWords, drlEventDays, DRL_MARKS, phieuCode, drlEventKey, hiddenByMark, groupMark, markSnapshot, schoolYear, DRL_CRITERIA, drlRank, drlScore, currentSemesterLabel, drlTracking, readDrlCache, drlNeedsReload, loadDrlEvents
- Dùng ở: admin-users.js, drl-book.js, drl-events-store.js, drl-import.js, drl-ranking.js, living-room.js
- Test: drl-events, drl-rows

**src/modules/drl-import.js**: Nhập 1 file quét ĐRL (tiện ích MyHome xuất) vào sổ + database. Cả quy trình nút Cập nhật nằm ở drl-book.js (anh chốt 2026-12-25). 1. (drl-book.js) Sổ ~/MyHome/Điểm rèn…
- Export: HAIKU, HAIKU_BATCH, filePosts, keyPosts, fileTime, sortPosts, dateRangeOf, fillDates, eventOf, fillWithHaiku, samePrompt, parseSame, checkSameWithHaiku, suspectNote, importReport, importScanFile, KNOWN_PER_CLUB, scannerKnown, encodeKnown
- Dùng ở: drl-book.js, living-room.js

**src/modules/drl-marks-store.js**: Ô check sự kiện ĐRL của từng Member: users/{uid}/timetable/drlMarks { marks: { [khoá sự kiện]: { registered, joined, duplicate, hidden, title, points, criterion,…
- Export: subscribeDrlMarks, saveDrlExtra, saveDrlMark, readDrlScan, markDrlScan
- Dùng ở: living-room.js

**src/modules/drl-ranking.js**: Bảng xếp hạng Điểm rèn luyện (tab Sự kiện ở Phòng khách, Admin + Member xem, anh chốt 2026-12-24): tên + tổng ĐRL học kì hiện tại của từng User/Member (từ 0.7.20, kể cả…
- Export: drlRankingRows, RANKING_TOP, RANKING_MIN_TOTAL, drlRankingHtml, DRL_RANKING_ROLES, loadDrlRankingMembers, scoreEntry, sameScore, loadPublicDrlRanking, mergePublicOwn, loadOwnDrlScore, loadDrlScores, deleteDrlScore, saveDrlScore
- Dùng ở: living-room.js

**src/modules/drl-scan.js**: Quét ĐRL: phần đọc bài trong trang CLB (tiện ích MyHome dùng, scripts/build-extension.mjs tạo ra chrome-extension/drl-page.js) và phần nhận key ĐRL + nhờ Haiku điền…
- Export: MAX_POSTS, foldText, hasDrlKey, postTime, scanOrder, HAIKU_HEAD, haikuText, haikuPrompt, parseHaiku, withMissing, extensionPageSource, scanClubPage
- Dùng ở: drl-import.js, scripts/build-extension.mjs
- Test: drl-scan

**src/modules/firestore-metered.js**: Firestore có đếm lượt đọc: dùng thay 'firebase/firestore' trong app (mọi hàm khác giữ nguyên). Chỉ đếm dữ liệu lấy từ máy chủ; dữ liệu từ bộ nhớ trên máy không tính.
- Export: getDoc, getDocs, onSnapshot, runTransaction
- Dùng ở: admin-users.js, anki-store.js, calendar-store.js, card-guide.js, class-roster.js, cloud-store.js, curriculum-store.js, data-backup.js và 18 file khác

**src/modules/greeting.js**: Ngày tháng tiếng Việt và tên gọi theo tài khoản đang dùng.
- Export: formatVietnameseDate, formatFullVietnameseDate, formatShortVietnameseDate, greetingName, givenName
- Dùng ở: account-display.js, living-room.js
- Test: living-room-greeting

**src/modules/guest-login.js**: Hộp "Đăng kí hoặc đăng nhập?" (0.7.9): web mở ra là Phòng khách với vai Guest, chỉ khi bấm nút Guest trên thanh đầu trang mới hiện hộp này.
- Export: GUEST_LOGIN_TITLE, GUEST_LOGIN_TEXT, GUEST_LOGIN_NOTE, closeGuestLogin, openGuestLogin
- Dùng ở: main.js
- Test: auth-multi-account, firebase-cloud, gmail-only

**src/modules/hiu-import.js**: Nhận lịch HIU do tiện ích MyHome (menu Cập nhật TKB) gửi sang dưới dạng thư từ student.hiu.vn — chỉ chấp nhận nguồn đó.
- Export: HIU_ORIGIN, PENDING_EVENT, PROGRESS_EVENT, readPendingHiuImport, clearPendingHiuImport, startHiuImportListener
- Dùng ở: main.js, living-room.js
- Test: hiu-collector

**src/modules/hover-text.js**: Hover toàn web (anh chốt 2026-12-12): khung phóng 3%, chữ phóng 8%.
- Export: HOVER_SELECTOR, wrapBareText, startHoverText
- Dùng ở: main.js
- Test: typography

**src/modules/leaderboard.js**: Bảng xếp hạng ở Phòng khách → tab Sự kiện (0.6.53, anh chốt 2026-12-10). Cloud Function nightlyLeaderboard (functions/index.js) tính mỗi đêm cho ngày hôm qua và ghi 1…
- Export: BOARD_CATEGORIES, leaderboardHtml, loadLeaderboard
- Dùng ở: living-room.js
- Test: leaderboard

**src/modules/lecture-recorder.js**: Ghi âm bài giảng (mở từ nút Audio của từng bài trong Thư viện). - Hai đồng hồ song song: thời gian ghi (dừng khi tạm dừng) và giờ thực tế.
- Export: REPLAY_BEFORE_MS, replayStart, formatElapsed, formatClock, marksText, openLectureRecorder
- Dùng ở: library.js
- Test: lecture-recorder

**src/modules/lecturer-photo.js**: Ảnh giảng viên: tên tệp = họ tên không dấu, bỏ học vị (src/assets/giang-vien/README.md).
- Export: lecturerSlug, lecturerPhotoFor
- Dùng ở: library.js

**src/modules/lesson-builder-dialog.js**: Hộp thoại Soạn bài (Admin, app Mac): chuỗi 3 bước Nội dung → Chuẩn hoá → Bộ câu hỏi (0.6.77 bỏ hẳn bước Tổng quan). Mỗi bước là một file md trong kho Obsidian;
- Export: lessonRenameCheck, showLessonChange, renameLessonBuild, clearLessonBuild, ensureLessonDoc, openLessonBuilder
- Dùng ở: library.js
- Test: anki-move-deck, lesson-admin-edit, lesson-builder-flow, lesson-builder, md-view, tauri-app

**src/modules/lesson-builder.js**: Soạn bài (Admin, app Mac): slide → md → md chuẩn hoá → thẻ lật. Ba chặng, dừng cho anh duyệt sau mỗi chặng. Không phụ thuộc Firebase/Tauri để kiểm thử được.
- Export: STAGES, FLASHCARD_FILE, QUESTION_DRAFT_FILE, draftFileText, draftFileData, OUTLINE_FILES, AUTO_STAGES, stageIndex, MODELS, DEFAULT_MODEL, STAGE_MODELS, stageModel, modelFor, driveFolderId, lessonDocKey, docMarkdown, texHtml, DOC_FORMAT, docHtml, APP_ONLY, NOTICE_HEADING, WORK_ROOT, lessonFolder, midLessonFolder, oldLessonFolder, cardsToMarkdown, cardsFromMarkdown, stageFile, oldOverviewFile, overviewMoves, redoMoves, plainLinks, oldStageFile, flashcardFile, oldFlashcardFile, renameStageLinks, stageDocKey, lessonDocKeyOf, stageDocName, docLessonName, lessonDocTitle, lessonFiles, rememberDeckFile, deckFile, mergeFlipCards, flipCardsForVault, googleDocId, docEditUrl, sessionTimeLabel, bareLessonTitle, lessonHeading, markSlides, extractMarkdown, stripImageCaptions, NORMALIZE_SKILL, skillBody, stampTime, QUIZ_NOTE, normalizePrompt, splitPractice, practiceItems, practiceCards, isQuizLesson, quizPassages, looksLikeQuiz, PRACTICE_SUFFIX, practiceTitle, practiceSlug, documentHeadings, fixOutlineLinks, tidyOutline, CARDS_SKILL, CARD_BATCH, lessonSections, cardBatches, cardsBatchPrompt, parseBatchCards, flashcardMarkdown, flashcardProgress, cardsPrompt, stripFence, noticeItems, parseCards, QUESTION_SOURCES, lineKey, NOTE_LINE, NOTE_PLAIN, sourceLines, shownLine, EXPLANATION_RULE, PART_RULE, QUESTION_FORMAT, DEFAULT_QUESTION_RULES, questionsPrompt, DEFAULT_FLIP_RULES, FLIP_FORMAT, flipQuestionsPrompt, chapterLevel, wholeLessonLines, splitChapters, splitParts, partPassage, partText, plainBold, plainCard, parseQuestions, orderVerdicts, plainHeadings, shuffleChoices, questionAid, usedKeys, savedQuestionCount, MANUAL_PASSAGE, blankQuestion, onlyMcq, questionsSection, savedCardKeys, liveKeys, addQuestionsSection, filledChoices, fillQuestionPrompt, parseFill, hasContent, contentMark, normalizeStale, bareLessonName, renameMoves, lessonCleanup, periodCount
- Dùng ở: anki-editor.js, lesson-builder-dialog.js, library.js, obsidian-dialog.js, practice-admin.js, practice-questions.js
- Test: lesson-admin-edit, lesson-builder-anki-sync, lesson-builder-doc-html, lesson-builder-flow, lesson-builder-outline, lesson-builder-questions, lesson-builder-whole-lesson, lesson-builder và 2 file khác

**src/modules/lesson-plans.js**: Danh sách buổi học do Admin soạn cho từng giảng viên của học phần. shared/lessonPlansAdmin — bản làm việc của Admin (tên bài giảng, trạng thái), chỉ Admin đọc/ghi.
- Export: tagProposalId, planKey, subscribePublicPlans, subscribeAdminPlans, saveAdminPlanTitle, saveAdminPlanTitles, saveAdminPlanSections, saveAdminPlanTag, groupTagProposals, subscribeTagProposals, proposeSessionTag, resolveTagProposal, publishPlan, hidePlan, findAdminMemberUid
- Dùng ở: data-backup.js, library.js, living-room.js
- Test: role-permissions

**src/modules/library-link.js**: Nối lịch học với Thư viện: tìm học phần / giảng viên theo tên (tên trong lịch HIU không có học vị). Học vị có thể kèm mã số trong ngoặc, vd "CK1 (6554). Giảng Viên Văn".
- Export: TITLE_PREFIX, normalizeName, normalizePerson, findLibraryCourse, isSameLecturer, lessonTitleKey, MAX_LESSON_TITLE, cleanLessonTitle, formatSessionDate, weekdayLabel, SESSION_TAGS, SESSION_TAG_ORDER, isSessionTag, autoSessionTag, numberSessions, withTags, periodCount, sessionLabel, isDocumentLecturer, docSectionCount, docSections, lecturerSessions, lessonLines, withTitles, planStatus, PLAN_STATUS_LABELS, sessionLoad, lessonMovePlan, requestLibraryCourse, takeLibraryCourseRequest
- Dùng ở: calendar-data.js, calendar-store.js, curriculum-store.js, lesson-builder.js, lesson-plans.js, library.js, living-room.js, obsidian-vault.js và 1 file khác
- Test: lecturer-sessions, lesson-builder, lesson-move-load, library-doc-sections

**src/modules/library-resource-access.js**: Quyền dùng tài nguyên trong Thư viện. Giảng viên: Drive (sources) — thư mục chung của giảng viên. Từng buổi học: Slide, Photo, Audio, Doc, Anki.
- Export: LIBRARY_RESOURCES, SESSION_RESOURCES, SESSION_RESOURCE_LABELS, sessionSlug, lessonSlug, sessionResourceKey, isMemberResourceKey, isPublicDriveLinkKey, filterPublicDriveLinks, splitLibraryLinks, visibleLibraryResources, canUseLibraryResource, canOpenLibraryLink, resourceDeniedMessage
- Dùng ở: cloud-store.js, library.js, living-room.js
- Test: library-doc-sections, library-resource-access

**src/modules/library.js**: Thư viện: học kỳ → học phần → giảng viên → buổi học, link Slide/Photo/Audio/Doc/Anki, sửa link (Admin).
- Export: ADMIN_EDIT_SELECTOR, bindAdminLinkEdit, renderLibrary, mountLibrary
- Dùng ở: main.js
- Test: anki-move-deck, lesson-admin-edit, lesson-builder, library-resource-access, library-semester-summary, tauri-app

**src/modules/live-listeners.js**: Kênh dữ liệu dùng chung suốt phiên — tiết kiệm lượt đọc Firestore. Mỗi tài liệu / truy vấn chỉ mở MỘT listener cho cả app; trang nào cần thì đăng kí nghe chung.
- Export: shareListener, listenDoc, listenQuery, sharedSnapshot, closeAllListeners, openListenerCount
- Dùng ở: main.js, admin-users.js, anki-store.js, calendar-store.js, cloud-store.js, drl-marks-store.js, lesson-plans.js, notes-store.js
- Test: live-listeners

**src/modules/living-room.js**: Phòng khách: lịch tháng, thẻ buổi học, Sự kiện và phiếu ĐRL, Deadline, Ghi chú.
- Export: hasPersonalTimetable, canMarkDrl, renderLivingRoom, fitCourseNames, mountLivingRoom
- Dùng ở: main.js
- Test: calendar-data, guest-visit-speed, hiu-collector, leaderboard, living-room-greeting, role-permissions

**src/modules/managed-accounts.js**: Danh sách tài khoản con và chuyển nhanh sang tài khoản con (Admin).
- Export: allowedChildRoles, subscribeManagedChildren, createManagedChild, requestManagedToken, disableManagedChild, findOrCreateTestChild, renderManagedAccounts
- Dùng ở: main.js, auth.js, data-backup.js
- Test: account-switcher, role-permissions

**src/modules/md-view.js**: Hiển thị markdown trong Soạn bài (0.6.61): công thức $...$ / $$...$$ vẽ bằng KaTeX, chữ đậm, nghiêng, tiêu đề, danh sách lồng, bảng.
- Export: MATH, RED, RED_TAG, redWrap, hasMath, hasTable, hasMarkdown, explainMd, mathHtml, inlineHtml, rawText, mdFromEdit, markdownHtml, formatLine, indentUnit, bulletMark, enterItem, enterEmptyItem, linePrefix, backspaceAt, deleteForwardAt, joinLines, goneSpanLines, cellMd, tableCells, tableAt, tableEdit, insertTable
- Dùng ở: anki-view.js, lesson-builder-dialog.js
- Test: md-view

**src/modules/notes-data.js**: Dữ liệu ghi chú (thuần JS, không phụ thuộc Firebase để test được).
- Export: MAX_NOTES, MAX_NOTE_LENGTH, cleanNotes, upsertNote, mergeNotes
- Dùng ở: data-backup.js, notes-store.js
- Test: notes

**src/modules/notes-store.js**: Ghi chú ở Phòng khách: mỗi ghi chú một thẻ riêng. Có tài khoản: users/{uid}/notes/list { items: [{ id, text, createdAt, updatedAt }] } (theo tài khoản, có trong sao…
- Export: subscribeNotes, saveNote, removeNote
- Dùng ở: living-room.js

**src/modules/obsidian-dialog.js**: Chạy trong app Mac, chỉ Admin: chọn kho Obsidian, mở ghi chú buổi học, xuất thẻ ra kho.
- Export: openLessonInObsidian, openLessonNoteInObsidian, openObsidianDialog
- Dùng ở: main.js, library.js

**src/modules/obsidian-vault.js**: Nối MyHome với kho Obsidian: tên thư mục/file an toàn, ghi chú buổi học, bộ thẻ → Markdown. Không phụ thuộc Firebase/Tauri để kiểm thử được.
- Export: NOTE_TEMPLATE, CARDS_FOLDER, CARDS_NOTICE, MYHOME_LIBRARY_URL, safeName, DRIVE_ROOT, semesterFolder, sessionNotePath, fillLessonNote, cardToMarkdown, visibleCards, deckToMarkdown, deckFilePaths
- Dùng ở: lesson-builder-dialog.js, lesson-builder.js, obsidian-dialog.js
- Test: obsidian-vault

**src/modules/practice-admin.js**: Cài đặt Phòng tập (Admin): thả ảnh / dán chữ vào "Câu hỏi", dán "Đáp án", bấm Tạo câu hỏi → Claude soạn câu trắc nghiệm, anh Bỏ hoặc Lưu từng câu.
- Export: openPracticeAdmin
- Dùng ở: main.js, practice-room.js

**src/modules/practice-answers.js**: Đáp án Phòng tập phía web (0.7.4): gói câu hỏi công khai không có đáp án, web hỏi Cloud Function practiceAnswers mỗi lần tối đa 5 câu, hỏi trước vài câu kế tiếp (lúc…
- Export: ANSWER_BATCH, AHEAD, answerIndex, rememberAnswers, knownAnswer, isBlocked, setAnswerCaller, LIMIT_MESSAGE, isDayLimit, prefetchAnswers, prefetchAhead, resolveAnswer, resetAnswers
- Dùng ở: practice-battle.js, practice-quiz.js, practice-store.js
- Test: practice-answers

**src/modules/practice-battle.js**: Thi đấu ở Phòng tập (anh chốt 2026-12-10). Luật chơi + cấu trúc dữ liệu: battle-rules.js.
- Export: hostBattle, mountBattleJoin
- Dùng ở: main.js, practice-quiz.js
- Test: battle-rules, practice-answers

**src/modules/practice-math.js**: Phòng tập: tính nhẩm phép cộng và phép trừ, mỗi phép 13 cấp (Lv 0–12). Đề sinh ngẫu nhiên và chấm bằng code, không gọi AI.
- Export: MAX_LEVEL, SECONDS_PER_QUESTION, OPERATIONS, STREAK_TO_MOVE, carryCount, LEVELS, SUB_LEVELS, SUB_TITLES, levelTitle, questionKey, mulCarryCount, MUL_LEVELS, DIV_TITLES, secondsFor, makeQuestion, questionText, isCorrect, nextProgress
- Dùng ở: practice-room.js
- Test: practice-math

**src/modules/practice-packs.js**: Gói câu hỏi Phòng tập theo chương (anh chốt 2026-12-09): giảm lượt đọc Firebase.
- Export: packIdOf, packSource, compactCard, packEntry, packItems, packSummary, buildPacks, topicChapters, topicImages, topicPacks, aheadImages, packLabel, bigPackNotes
- Dùng ở: practice-admin.js, practice-quiz.js, practice-room.js, practice-store.js
- Test: practice-packs

**src/modules/practice-proposals.js**: Đề xuất sửa câu hỏi Phòng tập (0.7.4, anh chốt 2026-12-22): User, Member, Mod gửi đề xuất ngay trong lúc làm bài; chỉ Admin duyệt.
- Export: PROPOSER_ROLES, canProposePractice, NOTE_MAX, buildProposal, applyProposal, proposalFormHtml, proposalItemHtml, openPracticeProposal, openPracticeReview
- Dùng ở: practice-quiz.js, practice-room.js, practice-store.js
- Test: practice-proposals

**src/modules/practice-questions.js**: Câu hỏi Phòng tập (anh chốt 2026-12-06): Admin thả ảnh hoặc dán chữ vào "Câu hỏi", dán "Đáp án", Claude soạn nhiều câu, chỉ trắc nghiệm (0.6.43, trước đó có cả thẻ lật);
- Export: PRACTICE_TOPICS, TOPIC_CHILDREN, isPracticeTopic, isAnatomyTopic, isImageTopic, topicKeys, topicFullLabel, fileExtension, fileKind, pastedFile, ACCEPT_FILES, PRACTICE_FORMAT, PROMPT_PLACEHOLDERS, DEFAULT_PROMPT, practicePrompt, parsePracticeQuestions, withImage, splitBilingual, PRACTICE_DECKS, questionSource, chapterName, deckChapters, pickQuestions, cardImage, quizItems, shuffled, choiceOrder
- Dùng ở: battle-rules.js, practice-admin.js, practice-battle.js, practice-packs.js, practice-quiz.js, practice-store.js
- Test: practice-questions

**src/modules/practice-quiz.js**: Làm bài ở các mục Giải phẫu, Sinh lý… của Phòng tập: câu hỏi Admin đã lưu (thẻ lật + trắc nghiệm), xáo thứ tự. Ai cũng học được (anh chốt 2026-12-06).
- Export: QUIZ_MODES, QUIZ_SECONDS, RIGHT_PAUSE, WRONG_PAUSE, mountTopicQuiz
- Dùng ở: practice-room.js
- Test: practice-answers, practice-time, typography

**src/modules/practice-room.js**: Phòng tập: giao diện game tính nhẩm. Luật sinh đề / chấm / lên xuống cấp ở practice-math.js.
- Export: renderPracticeRoom, mountPracticeRoom
- Dùng ở: main.js
- Test: practice-questions, practice-time

**src/modules/practice-store.js**: Câu hỏi Phòng tập trên Firestore: practiceQuestions/{id} = { topic, card, createdBy, createdAt, title? }.
- Export: loadPracticeIndex, loadPracticePacks, loadPracticeQuestions, savePracticeQuestion, updatePracticeQuestion, deletePracticeQuestion, sendPracticeProposal, loadPracticeProposals, reviewPracticeProposal, setPracticeHidden, addToPracticePacks, uploadPracticeImage, storePracticeImages, practiceImageSrc, prefetchPracticeImages, rebuildPracticePacks
- Dùng ở: data-backup.js, practice-admin.js, practice-battle.js, practice-proposals.js, practice-quiz.js, practice-room.js

**src/modules/practice-time.js**: Giờ luyện tập ở Phòng tập (0.6.53, anh chốt 2026-12-10): - Chỉ đếm khi đang làm bài (có câu hỏi trên màn hình, kể cả Tính nhẩm) và trang đang hiện;
- Export: PRACTICE_LIMITS, PRACTICE_IDLE_MS, PRACTICE_SAVE_MS, practiceLimit, minutesText, practiceLimitMessage, readPractice, withLocalPractice, usedToday, createPracticeClock, savePracticeTime
- Dùng ở: practice-quiz.js, practice-room.js, study-fire.js
- Test: practice-time, study-proof

**src/modules/presence.js**: Đếm người online và số người đã truy cập (kể cả Guest chưa đăng nhập), hiện ở menu Tài khoản › Thông tin.
- Export: ONLINE_WINDOW_MS, VISITOR_ID_PATTERN, visitorId, isNewVisit, startPresence, loadPresenceCounts
- Dùng ở: main.js
- Test: account-menu

**src/modules/public-resources.js**: Tài nguyên công khai đã duyệt (sharedResources): câu truy vấn và phần hiển thị.
- Export: publicResourceQuerySpec, renderPublicResources, mountPublicResources
- Test: user-database-environments

**src/modules/read-meter.js**: Đếm lượt đọc Firestore của từng tài khoản (ước tính phía app, xem firestore-metered.js).
- Export: READ_MARKUP, FREE_READS_PER_DAY, USD_PER_100K_READS, READ_EVENT, dayKey, monthKey, shown, addReads, pendingReads, pendingMonthReads, flushReads, staleDays, summarizeUsage, watchOwnUsage, ownUsage, ownUsageUid
- Dùng ở: main.js, account-menu.js, admin-users.js, firestore-metered.js, presence.js, read-usage-view.js
- Test: read-meter

**src/modules/read-usage-view.js**: Giao diện lượt đọc Firebase: số nhỏ cạnh nút Tài khoản, chi tiết trong menu Tài khoản, bảng Theo dõi ở trang Quản trị.
- Export: clockTime, shortStudy, usageCalendarMarkup, usageDetailMarkup, updateReadMeter, buildReadRows, estimateMonthCost, adminReadsTotals, ROLE_ORDER, PERIODS, nextPeriod, sortReadRows, joinedCell, studyCell, adminReadsMarkup
- Dùng ở: main.js, account-menu.js, admin-users.js
- Test: read-meter, study-fire

**src/modules/resource-submission-policy.js**: Luật Đóng góp tài nguyên: ai được gửi, dữ liệu gửi lên và kết quả duyệt.
- Export: canOpenSubmissionPanel, buildResourceSubmission, buildSubmissionReview
- Dùng ở: resource-submissions.js
- Test: resource-submissions

**src/modules/resource-submissions.js**: Giao diện Đóng góp tài nguyên: gửi link, theo dõi và duyệt (resourceSubmissions).
- Export: renderResourceSubmissions, mountResourceSubmissions, buildResourceSubmission, buildSubmissionReview, canOpenSubmissionPanel
- Dùng ở: main.js
- Test: resource-submissions

**src/modules/role-preview.js**: Vai đang xem trên giao diện (Admin có thể xem thử vai khác), đọc từ thẻ <html>.
- Export: currentEffectiveRole, isReadOnlyRole
- Dùng ở: anatomy-books.js, library.js, living-room.js, obsidian-dialog.js, practice-room.js, resource-submissions.js, search-palette.js, study-room.js và 1 file khác
- Test: role-preview

**src/modules/search-palette.js**: Ô Tra cứu (⌘K / Ctrl+K): tìm trong thẻ MyHome; riêng app Mac tìm thêm trong kho Obsidian.
- Export: cardResultsHtml, vaultResultsHtml, resultsSummary, deckSearchLabel, cardPreviewHtml, GUEST_SEARCH_MESSAGE, lockedPreviewHtml, vaultPreviewHtml, toggleSearchPalette
- Dùng ở: main.js
- Test: search-palette, trial-usage

**src/modules/semester-calendar.js**: Học kỳ theo ngày: học kỳ nào đang diễn ra, tuần thứ mấy, và trạng thái Đã xong / Đang học / Sắp tới.
- Export: semesterOn, semesterStatus, semesterDateText, withDatedStatus, yearWeek, weekSemesterText
- Dùng ở: curriculum-store.js, library.js, living-room.js

**src/modules/session-icons.js**: Icon tài nguyên buổi học (Slide, Photo, Audio, Doc, Anki…) + thông báo nhỏ cạnh con trỏ. Thư viện và Phòng khách dùng chung.
- Export: SESSION_ICONS, chipToast
- Dùng ở: library.js, living-room.js

**src/modules/site-footer.js**: Chân trang chung của My Home: lời giới thiệu của anh Hoàng, link mã nguồn trên GitHub và chỗ đặt mã QR Zalo để liên hệ.
- Export: SOURCE_REPO_URL, siteFooterHtml
- Dùng ở: main.js
- Test: site-footer

**src/modules/study-fire.js**: Giữ lửa (0.5.86, luật mới 0.6.53). Luật nằm ở functions/src/fire-rules.js (dùng chung với bảng xếp hạng hằng đêm): - Từ 10/12/2026: đạt 1 trong 3 mục tiêu trong ngày là…
- Export: FIRE_EVENT, KEEP_RULE_TEXT, GIFTS, GIFT_KEYS, activeGifts, giftDaysLeft, giftCells, giftBonus, giftUntil, showsFire, fireInfo, fireReady, currentFire, fireDayEntry, resetFire, currentCardLimit, ensureFire, noteFireToday, fireRows, hoursText, fireTableMarkup, openFireTable, fireBadgeMarkup, paintFire, BASE_CARDS, FIRE_START, KEEP_CARDS, KEEP_PRACTICE_SECONDS, KEEP_STUDY_SECONDS, STEP_CARDS, dayKept, fireCardLimit, nextDay, rollFire
- Dùng ở: main.js, admin-users.js, critters.js, practice-room.js, study-room.js, trial-usage.js
- Test: study-fire

**src/modules/study-guard.js**: Chống gian lận khi học thẻ ở Phòng học (0.6.53, anh chốt 2026-12-10). Áp dụng cho User và Member (người có lửa, lên Bảng xếp hạng).
- Export: MIN_ANSWER_MS, FAST_STREAK, LOCK_MS, GUARD_ROLES, guardsRole, weekStart, strikeCount, lockedUntilMs, isLocked, nextStrike, strikeMessage, createFastCounter, loadGuard, guardLocked, guardLockedUntil, recordStrike, lockedPageHtml, showStrikeNotice
- Dùng ở: main.js, study-fire.js, study-room.js
- Test: study-guard

**src/modules/study-proof.js**: Số liệu học gửi cho Bảng xếp hạng và lửa (0.7.4, anh chốt 2026-12-22): users/{uid}/studyProof/{ngày giờ VN} = { cards, studySec, practiceSec, at }.
- Export: PROOF_SYNC_MS, PROOF_FORCE_MS, vnDayOf, proofTarget, planProof, syncStudyProof, proofToday
- Dùng ở: main.js, practice-time.js, study-room.js
- Test: study-proof

**src/modules/study-room.js**: Phòng học: cây bộ thẻ, màn học thẻ, lịch học (ô vuông theo ngày), lưu tiến độ, hạn mức User.
- Export: buildStudyTree, HIDDEN_GROUP, defaultOpenIds, treeOpenIds, STUDY_TREE, ACTIVITY_LEVELS, ACTIVITY_NAMES, activityLevel, heatLegend, buildActivityDays, todaySummary, recordStudyActivity, limitBreakdown, canResetDeck, canViewDeckOverview, canHideCards, canDeleteCards, mcqTapAction, completionLine, renderStudyRoom, requestStudyNode, studyNodeForDeck, studyNodeForLecturer, mountStudyRoom
- Dùng ở: main.js, library.js, living-room.js, search-palette.js
- Test: account-menu, anki-cards, card-hiding, class-roster, deck-settings, lecturer-public-names, lesson-builder-flow, role-preview và 6 file khác

**src/modules/study-time.js**: Giờ ngồi học ở Phòng học (0.5.81). Luật anh Hoàng chốt ngày 2026-11-22: - Chỉ đếm khi màn hình thẻ học (trắc nghiệm, lật, che ảnh) đang mở và trang đang hiện;
- Export: IDLE_MS, IDLE_CREDIT_MS, SAVE_EVERY_MS, dayOf, creditMs, awayCreditMs, addSpan, studySeconds, studyTotals, clockText, createStudyTime, withLocalTime
- Dùng ở: main.js, account-menu.js, admin-users.js, practice-room.js, practice-time.js, read-usage-view.js, study-fire.js, study-guard.js và 1 file khác
- Test: practice-time, study-time

**src/modules/study-today.js**: Cầu nối nhỏ giữa Phòng học và menu Tài khoản: Phòng học báo số liệu học (kể cả phần chưa kịp lưu lên tài khoản) để mục Lịch sử hiện đúng số ngay, không phải đọc lại…
- Export: setStudyActivityProvider, studyActivityFor, unionDecks
- Dùng ở: main.js, study-room.js
- Test: account-menu

**src/modules/tauri-app.js**: Nhận biết web đang chạy trong app Mac (Tauri) và gọi lệnh phía Rust.
- Export: isTauriApp, googleIdTokenFromApp, vaultDefaultPath, vaultCheck, vaultRead, vaultCreate, vaultWrite, vaultRename, vaultPrune, vaultRemove, vaultOpen, vaultSearch, lessonImportFile, lessonPasteText, lessonClaude, practiceClaude, practiceImage, drlBookRead, drlBookWrite, drlCollectDownloads, drlScanFiles, drlScanRead, drlOpenScanner, drlPreflight, drlCloseScanner, drlFix, openLink, openDriveFile, driveFindDoc, driveTrashDoc, driveSaveDoc, routeExternalLinks, vaultContext, vaultPath, saveVaultPath
- Dùng ở: main.js, ai-ask.js, anki-editor.js, auth.js, lesson-builder-dialog.js, library.js, living-room.js, obsidian-dialog.js và 4 file khác
- Test: tauri-app

**src/modules/translated-books-data.js**: Sách dịch (0.6.66): Kệ sách → Sách → Chương. Mỗi chương là một file HTML trên Storage: books/<mã chương>.html.
- Export: READER_ROLES, guestChapterCount, userChapterCount, chapterMinRole, canReadChapter, lockedMessage, chapterPath, isCoverId, coverPath, newBookId, emptyCatalog, normalizeCatalog, unsplitCount, changedMinRoles, chapterFileOrder, suggestChapterTitle, formatBookSize, spreadStart, NO_SCRIPT_POLICY, withNoScriptPolicy, isPhoneDevice, spreadFits, isCardShelf, isTextShelf, isAtlasShelf, columnLayout, dragTurn, inkBox, unionBox, fitCrop, ZOOM_MAX, clampPan, zoomAt, waitText, SPLIT_MIN_BYTES, chapterImagePath, chapterOriginalPath, imageSize, placeholderSrc, splitChapterImages, allowBlobImages
- Dùng ở: translated-books-web.js, translated-books.js, scripts/tach-hinh-chuong.mjs
- Test: translated-books

**src/modules/translated-books-pins.js**: Sách dịch – chế độ Điện thoại: đổi kết quả đọc chữ trên hình thành vị trí số chú thích (dùng ở scripts/gan-so-hinh.mjs) và đọc lại vị trí đó trong app (data-bk-pins…
- Export: answerCount, pinsFromOcr, fixPins, readPins
- Dùng ở: translated-books.js, scripts/gan-so-hinh.mjs
- Test: translated-books

**src/modules/translated-books-web.js**: Khung đọc sách chữ (0.7.38, kệ Phục hồi chức năng): Cuộn dọc giữ nguyên trang web của file;
- Export: openTextBook
- Dùng ở: translated-books.js

**src/modules/translated-books.js**: Sách dịch (0.6.66): ô "Sách dịch" ở Thư viện mở trang phủ màn hình: Kệ sách → Sách → Chương → đọc. Đọc: Cuộn dọc (mặc định) hoặc Lật trang.
- Export: openTranslatedBooks, closeTranslatedBooks
- Dùng ở: library.js

**src/modules/trial-usage.js**: Hạn mức của User, tính theo ngày (sang ngày mới tính lại), mỗi thứ chỉ tính một lần: cards  — số thẻ Anki học trong ngày (0.6.53: 200 + 20 × lửa, xem study-fire.js)    …
- Export: TRIAL_LIMITS, TRIAL_KINDS, trialLimit, isTrialRole, trialAllows, trialRemaining, trialLimitMessage, trialStartMessage, trialDay, loadTrialUsage, recordTrialUsage, useTrial
- Dùng ở: search-palette.js, study-room.js
- Test: trial-usage

**src/modules/user-store.js**: Hồ sơ tài khoản users/{uid} trên Firestore: tạo lần đầu khi đăng nhập và đọc lại.
- Export: ensureUserProfile, getUserProfile
- Dùng ở: auth.js
- Test: gmail-only, managed-accounts-emulator.integration, user-database-environments

### Cloud Functions

**functions/index.js**: Cloud Functions: tài khoản con (tạo, chuyển, khoá), đáp án Phòng tập (practiceAnswers, cả phần đáp án phòng thi đấu) và việc chạy mỗi đêm (bảng xếp hạng, mốc lửa, dọn…
- Export: createManagedAccount, issueManagedAccountToken, disableManagedAccount, practiceAnswers, nightlyLeaderboard, bookClaims, drlRankingPublic
- Test: admin-users-dashboard, book-claims, leaderboard, local-emulator, managed-accounts, practice-answers

**functions/src/battle-cleanup.js**: Dọn phòng thi đấu cũ (0.7.4): xoá phòng mở quá 1 ngày cùng danh sách người chơi bên trong. Chạy kèm lịch đêm nightlyLeaderboard.
- Export: BATTLE_KEEP_MS, BATTLE_BATCH, deleteOldBattles
- Dùng ở: functions/index.js
- Test: battle-rules

**functions/src/book-claims.js**: Mức đọc sách ghi vào phiên đăng nhập (custom claim "bk", 0.7.59): luật Storage xem bk thay vì tra hồ sơ users/{uid} → mở hình/chương sách không tốn lượt đọc Firestore.
- Export: bookLevel, nextClaims
- Dùng ở: translated-books.js, functions/index.js
- Test: book-claims

**functions/src/drl-ranking-public.js**: Bảng xếp hạng ĐRL công khai (0.7.25): mỗi lần drlScores/{uid} đổi, máy chủ ghi lại shared/drlRanking { semester, rows: [{ name, total, rank }] } cho Khách xem — chỉ tên…
- Export: publicRankingRows, rebuildDrlRankingPublic, rebuildLatestDrlRankingPublic
- Dùng ở: functions/index.js

**functions/src/fire-rules.js**: Luật giữ lửa và bảng xếp hạng, dùng chung cho web (src/modules/study-fire.js) và Cloud Functions (bảng xếp hạng hằng đêm).
- Export: FIRE_START, RULE2_START, OLD_KEEP_CARDS, OLD_KEEP_SECONDS, KEEP_CARDS, KEEP_STUDY_SECONDS, KEEP_PRACTICE_SECONDS, BASE_CARDS, STEP_CARDS, roomSeconds, practiceSeconds, entryCards, dayKept, fireCardLimit, isDay, nextDay, previousDay, cleanSnapshot, keptOn, rollFire, applyPenalty, ANCHOR_LAG, advanceAnchor, PROOF_STEP_SECONDS, PROOF_TOLERANCE_SECONDS, PROOF_DAY_SECONDS, proofEntry, mergeProofDays, BOARD_SIZE, BOARD_ROLES, boardName, boardEntry, buildBoard
- Dùng ở: drl-ranking.js, study-fire.js, study-proof.js, functions/src/leaderboard-job.js
- Test: leaderboard, study-proof

**functions/src/leaderboard-job.js**: Bảng xếp hạng hằng đêm (0.6.53): đọc lịch học của User/Member, ghi 1 tài liệu shared/leaderboard. Cùng lúc ghi mốc lửa users/{uid}/ankiStats/fire của từng người…
- Export: vnToday, ensureStudyProofStart, buildLeaderboard
- Dùng ở: functions/index.js
- Test: leaderboard, study-proof

**functions/src/managed-account-policy.js**: Luật tài khoản con: vai nào tạo được vai nào, kiểm tra tên và mã yêu cầu.
- Export: MANAGED_ROLE_CHILDREN, MAX_MANAGED_DEPTH, allowedManagedChildRoles, canCreateManagedChild, canIssueManagedToken, normalizeManagedDisplayName, validateRequestId
- Dùng ở: functions/index.js
- Test: managed-accounts

**functions/src/practice-answers.js**: Đáp án Phòng tập qua máy chủ (0.7.4, anh chốt 2026-12-22): gói câu hỏi công khai không còn đáp án, web hỏi đáp án vài câu một lần.
- Export: ANSWER_IDS_MAX, BATTLE_IDS_MAX, LOCK_MS, ROOM_MAX_AGE_MS, CACHE_MS, LOCK_CACHE_MS, ANSWER_LIMITS, validQuestionId, validIds, validBattleCode, createLimiter, createAnswerService
- Dùng ở: functions/index.js
- Test: practice-answers

**functions/src/practice-pack-job.js**: Lịch đêm (0.7.4): đổi gói câu hỏi Phòng tập cũ (còn đáp án) sang gói công khai không đáp án + bản đủ đáp án cho Admin, và ghi số KB của từng gói vào mục lục (Admin thấy…
- Export: stripOldPracticePacks
- Dùng ở: functions/index.js
- Test: practice-answers

**functions/src/practice-pack-strip.js**: Gói câu hỏi Phòng tập không kèm đáp án (0.7.4, anh chốt 2026-12-22). Dùng chung cho web (practice-packs.js) và Cloud Functions (lịch đêm bỏ đáp án khỏi gói cũ).
- Export: PACK_FORMAT, PACK_WARN_KB, PACK_MAX_KB, hashText, canonicalChoices, publicEntry, publicQuestions, isPublicPack, answerText, valueSize, docSize, docKb
- Dùng ở: practice-packs.js, practice-store.js, functions/src/practice-answers.js, functions/src/practice-pack-job.js
- Test: practice-answers, practice-packs

### App Mac (Rust)

**src-tauri/src/ai.rs**: Nút hỏi AI ở Phòng học: điều khiển Google Chrome bằng AppleScript. Lần đầu mở một cửa sổ Chrome riêng; các lần sau mở tab mới trong đúng cửa sổ đó (nhớ id cửa sổ).
- Lệnh: ai_ask_extension, ai_ask

**src-tauri/src/drive.rs**: Lưu bản chuẩn hoá (chặng 2 Soạn bài) thành Google Docs trong thư mục Drive của giảng viên, thư mục con "Docs".
- Lệnh: drive_find_doc, drive_trash_doc, drive_save_doc

**src-tauri/src/drl.rs**: Nút "Cập nhật" sự kiện ĐRL (Admin, app Mac): sổ ĐRL trên máy + mở tiện ích MyHome trong Cốc Cốc để quét.
- Lệnh: drl_book_read, drl_book_write, drl_collect_downloads, drl_scan_files, drl_scan_read, drl_preflight, drl_fix, drl_close_scanner

**src-tauri/src/google_auth.rs**: Đăng nhập Google qua trình duyệt ngoài (OAuth loopback + PKCE), trả id_token cho web.
- Lệnh: google_sign_in

**src-tauri/src/lesson.rs**: Soạn bài: nhận nội dung anh nhập/dán và nhờ Claude Code (đã đăng nhập trên Mac) xử lý từng chặng.
- Lệnh: lesson_import_file, lesson_paste_text, lesson_claude, practice_claude, practice_image
- Test: lesson-builder

**src-tauri/src/lib.rs**: Khởi động app Mac: mở cửa sổ, đăng ký các lệnh Rust mà web gọi được.

**src-tauri/src/local_drive.rs**: Mở file Google Drive ngay trên máy: Google Drive cho máy tính gắn mã file Drive vào thuộc tính mở rộng "com.google.drivefs.item-id#S" của từng file trong…
- Lệnh: open_drive_file

**src-tauri/src/main.rs**: Điểm chạy app Mac, chỉ gọi lib.rs. Prevents additional console window on Windows in release, DO NOT REMOVE!!

**src-tauri/src/search.rs**: Tìm trong kho Obsidian: file .md và chữ PDF mà plugin Text Extractor đã đọc. Không phân biệt dấu, hoa thường.
- Lệnh: vault_search, vault_context

**src-tauri/src/vault.rs**: Đọc/ghi ghi chú trong kho Obsidian: web chỉ đụng được file .md nằm đúng trong thư mục kho.
- Lệnh: vault_default_path, vault_check, vault_read, vault_create, vault_write, vault_prune, vault_remove, vault_rename, vault_open, open_link

### Tiện ích Chrome

**chrome-extension/ask.js**: App Mac MyHome mở trang này (chrome-extension://…/ask.html#{site, kind, content}): chuyển thẻ cho tiện ích rồi tự đóng.

**chrome-extension/background.js**: Tiện ích "MyHome – Hỏi AI": trang MyHome gửi { type: 'ask', url, text, paste } tới đây.
- Export: loadPrompts
- Test: drl-scan

**chrome-extension/drl-core.js**: Phần thuần (không gọi chrome.*) của trang quét ĐRL (drl.html, app MyHome mở), để test bằng node (tests/drl-extension.test.mjs).
- Export: SPEED, KNOWN_MAX, decodeJob, clock, postsFrom, weakPage, fileName, vnTime, exportJson
- Dùng ở: chrome-extension/drl.js
- Test: drl-extension

**chrome-extension/drl-page.js**: TỰ TẠO từ src/modules/drl-scan.js bằng scripts/build-extension.mjs — đừng sửa tay.
- Export: scanClubPage, foldText, hasDrlKey, postTime
- Dùng ở: chrome-extension/drl-core.js, chrome-extension/drl.js
- Test: drl-scan

**chrome-extension/drl.js**: Trang quét ĐRL (drl.html). Từ 1.6.0 (anh chốt 2026-12-25) chỉ app MyHome mở trang này, không còn quét tay: drl.html?auto=1&job=… : job = danh sách CLB + giờ đăng các…
- Test: drl-extension

**chrome-extension/hiu-bridge.js**: Cầu nối (thế giới riêng của tiện ích) trong trang HIU: thư từ collector → tiện ích.

**chrome-extension/hiu-collector.js**: TỰ TẠO từ src/hiu/collector.js bằng scripts/build-extension.mjs — đừng sửa tay.
- Test: ai-ask

**chrome-extension/hiu-shim.js**: Chạy trong trang HIU (MAIN) trước collector: thay vì mở tab My Home bằng window.open (dễ bị chặn), chuyển thư cho tiện ích;

**chrome-extension/info.js**: Thông tin tiện ích (menu › Thông tin). Mỗi lần sửa tiện ích: tăng "version" trong manifest.json và thêm một mục lên đầu.
- Export: AUTHOR, EXT_CHANGELOG
- Dùng ở: chrome-extension/popup.js

**chrome-extension/popup.js**: Menu nhỏ khi bấm biểu tượng tiện ích: Cập nhật TKB, Lấy bài viết mới, Sửa prompt, Thông tin.

**chrome-extension/prompts.js**: Prompt mặc định gửi kèm thẻ khi hỏi AI (giống src/modules/ai-ask.js). Anh sửa trong menu tiện ích › Sửa prompt.
- Export: DEFAULT_PROMPTS
- Dùng ở: chrome-extension/background.js, chrome-extension/popup.js
- Test: ai-ask

**chrome-extension/sites.js**: Trang AI (giống AI_SITES trong src/modules/ai-ask.js). query: trang nhận câu hỏi qua link; autoSend: trang tự gửi khi có ?q=.
- Export: SITES
- Dùng ở: chrome-extension/background.js

### Lệnh chạy trên máy

**scripts/ban-do-code.mjs**: Tạo docs/BAN-DO-CODE.md: bản đồ code để vào đúng file cần sửa mà không phải tìm lại từ đầu. Chạy: npm run map (sau khi thêm, xoá, đổi tên file hoặc hàm export).
- Export: MAP_FILE, TASKS, purposeOf, exportsOf, buildMap
- Test: ban-do-code

**scripts/build-extension.mjs**: Tạo chrome-extension/hiu-collector.js từ src/hiu/collector.js (menu Cập nhật TKB của tiện ích, gửi về web chính thức). Chạy: node scripts/build-extension.mjs — mỗi khi…
- Export: PRODUCTION_ORIGIN, extensionCollector
- Test: ai-ask, drl-scan, hiu-collector

**scripts/don-lich-su-bo-the.mjs**: Dọn lịch sử bộ thẻ (ankiDeckHistory) một lần: mỗi bộ thẻ giữ 10 bản lưu mới nhất, xoá bản cũ hơn.

**scripts/gan-so-hinh.mjs**: Sách dịch – chế độ Điện thoại: đọc vị trí các số chú thích trên hình (Apple Vision, chỉ chạy trên Mac) rồi ghi vào thẻ <img data-bk-pins="[[số,x,y,w,h],…]"> (toạ độ…

**scripts/local-tools.mjs**: Công cụ nhỏ cho npm run local (scripts/local.mjs): dọn thư mục firebase-export-* trống do lần lưu hỏng để lại, hỏi Firestore Emulator còn sống không.
- Export: removeEmptyExportDirs, firestoreAlive
- Dùng ở: scripts/local.mjs
- Test: local-emulator

**scripts/local.mjs**: npm run local — chạy My Home hoàn toàn trên máy: Firebase Emulator (Auth + Firestore + Functions + Storage, project demo-my-home-local) + Vite ở chế độ "emulator" tại…
- Test: local-emulator

**scripts/tach-hinh-chuong.mjs**: Tách hình khỏi các chương Sách dịch đã tải lên (0.7.58), hiện chỉ chạy trên Local (Firebase Emulator). Cách dùng: node scripts/tach-hinh-chuong.mjs <mã chương> [mã…
