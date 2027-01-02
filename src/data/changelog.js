// Nhật ký phiên bản My Home — mới nhất ở đầu. Mỗi lần thêm/sửa tính năng, ghi thêm vào phiên bản đang phát triển.
//   status: 'production' (đang thử ở máy), 'production' (đã phát hành chính thức).
//   changes: added = Thêm mới, improved = Cải tiến, fixed = Sửa lỗi, removed = Bỏ đi.
export const CHANGELOG = [
  {
    version: '0.7.69',
    date: '2027-01-02',
    title: 'Bản Việt hóa: bỏ chế độ Điện thoại, vuốt để lật và mở băng',
    status: 'production',
    changes: {
      added: [
        'Flash Cards, Lật trang trên điện thoại: vuốt lên = phím ↑ (mở / che hết băng), vuốt xuống = phím ↓ (mở lần lượt từng băng); vuốt ngang vẫn lật trang như ← →.'
      ],
      removed: [
        'Bản Việt hóa bỏ chế độ đọc Điện thoại ở mọi kệ (Flash Cards, Giải phẫu), chỉ còn Cuộn dọc và Lật trang. Ai đang để Điện thoại thì tự về Cuộn dọc.'
      ],
      fixed: [
        'Flash Cards Netter và Gray, chế độ Điện thoại: nhiều chỗ số 6 bị đọc thành 9 (hoặc ngược lại), tên chú thích hiện sai ô; vệt nét vẽ bị đọc thành số làm tên nằm giữa hình và ô thật không được che. Đọc lại vị trí số cho cả 18 chương (xét 6/9 theo vòng kín của chữ số, bỏ số bé bất thường, nhận thêm ô chỉ có số 1).'
      ]
    }
  },
  {
    version: '0.7.68',
    date: '2027-01-02',
    title: 'Phòng học: User, Member ngoài lớp học được',
    status: 'production',
    changes: {
      improved: [
        'Phòng học: User và Member chưa thuộc lớp K25-KP2 bấm Học ngay được như thường (User 200 thẻ mỗi ngày, có lửa và quà), không còn báo "Khu vực nội bộ". Chỉ Guest còn bị chặn Học ngay. Thư viện vẫn khoá phần bấm với người ngoài lớp.'
      ]
    }
  },
  {
    version: '0.7.67',
    date: '2027-01-02',
    title: 'Chân trang: gọn lời liên hệ và mã nguồn',
    status: 'production',
    changes: {
      improved: [
        'Chân trang: bỏ hai đoạn giới thiệu, chỉ còn ba dòng. Câu liên hệ đổi thành "Bất kỳ vấn đề nào liên quan đến bản quyền, góp ý nội dung hay sai sót, xin vui lòng liên hệ Zalo.", dòng mã nguồn ghi "GitHub: MyHome-by-ThanhHoang".'
      ],
      fixed: [
        'Phòng học: người ngoài lớp và Guest thấy đúng tên giảng viên/tài liệu anh tự thêm ở Thư viện (vd "Tài liệu: Chuẩn đoán hình ảnh (2026)") thay vì dãy mã "…-gv-custom-…". Chỉ công khai tên, số điện thoại và email vẫn giữ riêng.'
      ]
    }
  },
  {
    version: '0.7.66',
    date: '2027-01-02',
    title: 'Phòng học: thông báo khu vực nội bộ phóng to khi bấm Học ngay',
    status: 'production',
    changes: {
      improved: [
        'Người ngoài lớp bấm Học ngay: dòng "Khu vực nội bộ. Cám ơn bạn đã ghé thăm." phóng to lên cho dễ thấy, bấm lần nữa lại phóng to lần nữa.'
      ]
    }
  },
  {
    version: '0.7.65',
    date: '2027-01-02',
    title: 'Thư viện, Phòng học mở cho mọi người xem; hai tủ sách vào Thư viện',
    status: 'production',
    changes: {
      improved: [
        'Thư viện: ô tìm kiếm lên trên cùng, ngay dưới là hai tủ Sách giải phẫu và Bản Việt hóa; hàng học kỳ / học phần / Tài liệu gọn lại, nằm giữa "Chương trình đào tạo" và các ô học kỳ.',
        'Thư viện mở cho mọi người vào xem. Ai chưa thuộc lớp K25-KP2 (kể cả Guest) thì bấm vào học phần, tài liệu, ô tìm kiếm… đều báo "Khu vực nội bộ của lớp", chỉ mở được hai tủ sách.',
        'Phòng học cũng mở cho mọi người vào xem và bấm bộ thẻ; ai chưa thuộc lớp K25-KP2 bấm Học ngay thì báo "Khu vực nội bộ của lớp".',
        'Người ngoài lớp và Guest cũng thấy hàng Nhận biết / Thông hiểu / Vận dụng ở mỗi bài (bản xem trước có thêm bảng mức câu hỏi; Admin/Mod mở Phòng học là tự cập nhật).',
        'Thông báo khu vực nội bộ đổi thành "Khu vực nội bộ. Cám ơn bạn đã ghé thăm."; dòng giữ lửa đổi thành "Giữ lửa để tăng số thẻ học".',
        'Chân trang cách xa phần nội dung hơn, không còn dính liền.',
        'Phòng khách: bỏ hai nút sách, chỉ còn Sự kiện · Lịch học như cũ.',
        'Thư viện: ô tìm kiếm kéo hết chiều ngang; các nút Sách giải phẫu, Bản Việt hóa, học kỳ, học phần, Tài liệu co vừa chữ, lề trái, bỏ mũi tên.'
      ]
    }
  },
  {
    version: '0.7.64',
    date: '2027-01-01',
    title: 'Flash Cards: hình to hơn khi lật trang',
    status: 'production',
    changes: {
      improved: [
        'Bản Việt hóa, kệ Flash Cards, Lật trang: hình phóng to lấp phần trống của thẻ, gần bằng cỡ trong sách gốc; chân thẻ nằm sát đáy.'
      ],
      fixed: [
        'Kiểu Điện thoại: với các hình cao, ô che bị lệch khỏi con số, nay nằm đúng chỗ.'
      ]
    }
  },
  {
    version: '0.7.63',
    date: '2027-01-01',
    title: 'Flash Cards: hình nằm giữa thẻ',
    status: 'production',
    changes: {
      fixed: [
        'Bản Việt hóa, kệ Flash Cards: hình trên thẻ bị lệch về bên trái, nay nằm giữa thẻ.'
      ]
    }
  },
  {
    version: '0.7.62',
    date: '2027-01-01',
    title: 'Bản Việt hóa: nút Tách hình báo đã tách',
    status: 'production',
    changes: {
      improved: [
        'Bản Việt hóa (Admin): nút "Tách hình" ghi số chương chưa tách, tách hết thì đổi thành "Đã tách hình" có dấu tích. Sách đã tách trước đây bấm một lần để app kiểm và đánh dấu.'
      ]
    }
  },
  {
    version: '0.7.61',
    date: '2027-01-01',
    title: 'Phòng khách: nút sách riêng, tách hình mọi kệ sách',
    status: 'production',
    changes: {
      improved: [
        'Phòng khách: Sự kiện · Lịch học giữ như cũ; Sách giải phẫu và Bản Việt hóa thành hai nút riêng ngay bên cạnh.',
        'Bản Việt hóa: nút "Tách hình" (Admin) dùng được cho mọi kệ, không chỉ Flash Cards. Sách chữ và sách giải phẫu tách hình xong vẫn giữ đúng vị trí nhãn, che nhãn (Điện thoại) và cắt lề hình như trước; chỗ hình được giữ sẵn đúng cỡ nên trang không xê dịch khi hình tải về.'
      ]
    }
  },
  {
    version: '0.7.60',
    date: '2027-01-01',
    title: 'Chân trang có link mã nguồn',
    status: 'production',
    changes: {
      added: [
        'Chân trang có link tới mã nguồn công khai "MyHome by ThanhHoang" trên GitHub.'
      ]
    }
  },
  {
    version: '0.7.59',
    date: '2027-01-01',
    title: 'Bản Việt hóa: quyền đọc mới, hình hiện nhanh hơn, không tốn lượt đọc',
    status: 'production',
    changes: {
      improved: [
        'Bản Việt hóa, quyền đọc mới: Khách đọc 2 chương đầu; User đọc 50% số chương (làm tròn lên) cộng thêm 1 chương, ví dụ sách 10 chương đọc được 6; Member đọc cả cuốn.',
        'Bản Việt hóa: mở hình và file chương không còn tốn lượt đọc Firestore. Vai trò đọc sách (User / Member) được máy chủ ghi sẵn vào phiên đăng nhập mỗi khi Admin đổi vai trò hoặc trạng thái tài khoản (và đối chiếu lại mỗi đêm). Phiên chưa có vai trò thì vẫn tra hồ sơ như cũ. Hạ quyền hoặc khoá tài khoản thì tối đa 1 giờ sau mới chặn được sách.',
        'Bản Việt hóa: mở chương là tải ngầm luôn các hình theo thứ tự trang (4 hình một lúc), hình sắp cuộn hoặc lật tới vẫn được ưu tiên; cả chương về máy nhanh gần gấp đôi. Hình đang tải hiện ô mờ chạy sáng thay cho chỗ trống.'
      ]
    }
  },
  {
    version: '0.7.58',
    date: '2027-01-01',
    title: 'Bản Việt hóa mở chương nhanh hơn, chân trang giới thiệu',
    status: 'production',
    changes: {
      added: [
        'Chân trang ở mọi trang: lời giới thiệu về hành trình làm web, tài nguyên chia sẻ phi lợi nhuận và chỗ mã QR Zalo để liên hệ về bản quyền, góp ý hay sai sót.'
      ],
      improved: [
        'Bản Việt hóa: hình trong chương được tách thành file riêng (giữ nguyên chất lượng, không nén lại). Trang chữ hiện gần như ngay, hình tải dần: hình sắp cuộn tới tải trước, còn lại tải ngầm. Chương "Đầu" của Netter từ 17,7 MB còn 243 KB chữ + 13,1 MB hình; mạng 20 Mbps mở trong khoảng 0,4 giây thay vì 8 giây. Admin tải chương HTML lên như cũ, app tự tách hình.',
        'Bản Việt hóa: lúc mở chương hiện cuốn sách lật trang, bước đang làm (tải chương về máy / dựng trang và hiện hình) và đồng hồ "Đã chờ … giây". Mở xong báo "Mở chương sau … giây".'
      ]
    }
  },
  {
    version: '0.7.57',
    date: '2027-01-01',
    title: 'Phòng khách: Bản Việt hóa và Sách giải phẫu',
    status: 'production',
    changes: {
      added: [
        'Phòng khách, cạnh Sự kiện / Lịch học: thêm nút "Bản Việt hóa" (tủ sách dịch, trước là ô "Sách dịch" ở Thư viện) và "Sách giải phẫu": kệ 8 cuốn giáo trình giải phẫu tiếng Việt (Nguyễn Quang Quyền, Nguyễn Hoàng Vũ, Nguyễn Văn Lâm, Mai Văn Thìn), mỗi cuốn có bìa. Dưới bìa ghi tác giả, trường, năm; bên phải có 2 nút Xem online (trình xem Google Drive ngay trong web/app) và Tải pdf (tải thẳng file). Guest thấy kệ, đăng nhập mới xem và tải được.'
      ],
      improved: [
        'Tủ "Sách dịch" đổi tên thành "Bản Việt hóa" và chuyển từ Thư viện ra Phòng khách.',
        'Thư viện và Phòng học chỉ dành cho User/Member thuộc lớp K25-KP2. Trong Quản trị, chi tiết mỗi User/Member có dòng "Lớp K25-KP2" kèm ô tick: tick là thuộc lớp. Bấm vào tên lớp để đổi tên. Guest và người chưa được tick mở Thư viện hoặc Phòng học sẽ thấy thông báo "Khu vực nội bộ của lớp K25-KP2, vui lòng liên hệ Admin nếu bạn có nhu cầu truy cập". Admin, Mod không đổi.'
      ],
      removed: [
        'Quản trị: bỏ nút "+ Cấp quyền" (quyền theo phạm vi) trong chi tiết tài khoản.'
      ]
    }
  },
  {
    version: '0.7.56',
    date: '2027-01-01',
    title: 'Sách dịch: bìa sách',
    status: 'production',
    changes: {
      added: [
        'Sách dịch: Admin bấm biểu tượng bút ở một cuốn sách là sửa được cả tên và bìa. Chép ảnh bìa rồi dán (⌘V) vào hộp, hoặc bấm Chọn ảnh; có nút Bỏ bìa. Ngoài kệ, sách có bìa hiện ảnh bìa thay cho biểu tượng sách.'
      ]
    }
  },
  {
    version: '0.7.55',
    date: '2026-12-31',
    title: 'Thư viện: Enter mở ngay ô bài mới',
    status: 'production',
    changes: {
      fixed: [
        'Thư viện, sửa tên bài của buổi học: bấm Enter ở ô cuối là ô bài mới hiện ra ngay, việc lưu tên bài chạy ngầm phía sau. Trước đây phải đợi lưu và đăng xong (có lúc 5–20 giây) nên tưởng Enter không ăn.'
      ]
    }
  },
  {
    version: '0.7.54',
    date: '2026-12-30',
    title: 'Prompt Tạo câu hỏi: danh sách chỉ 1 câu điền khuyết',
    status: 'production',
    changes: {
      changed: [
        'Soạn bài, prompt Tạo câu hỏi: ý dạng liệt kê (A, B, C, D) chỉ soạn 1 câu điền khuyết, trống mục cuối ("A, B, C, …"), thay cho trống lần lượt từng mục, để bộ câu gọn hơn. Câu Liệt kê cả danh sách vẫn giữ.'
      ]
    }
  },
  {
    version: '0.7.53',
    date: '2026-12-30',
    title: 'Nút Anki chỉ mở Phòng học, sửa bộ thẻ gộp vào Soạn bài',
    status: 'production',
    changes: {
      changed: [
        'Nút Anki ở buổi học: mọi vai (cả Admin) bấm vào là mở Phòng học để học bộ thẻ. Sửa thẻ chỉ còn ở Soạn bài › Câu hỏi (danh sách câu đã lấy), chỉ Admin, chỉ app Mac. Khung sửa bộ thẻ cũ không còn mở từ đâu (file vẫn giữ một thời gian).',
        'Lịch sử bộ thẻ: mỗi bộ chỉ giữ 10 bản lưu gần nhất; lưu mà vượt 10 thì bản cũ nhất của bộ đó tự xoá.'
      ],
      added: [
        'Danh sách câu đã lấy: nút "Bộ thẻ ▾" gồm Đăng / Ẩn khỏi Member, Lịch sử bộ thẻ + Khôi phục, Lấy từ Obsidian / Đẩy sang Obsidian, Chuyển sang bài khác trong buổi; cạnh đó ghi Đã đăng / Nháp.',
        'Danh sách câu đã lấy: đè tay kéo ⠿ rồi kéo để đổi thứ tự câu trong bộ thẻ; thẻ có hình thì hiện hình (chỉ xem), sửa chữ vẫn giữ hình.'
      ]
    }
  },
  {
    version: '0.7.52',
    date: '2026-12-30',
    title: 'Soạn bài: xoá và tìm câu đã lấy',
    status: 'production',
    changes: {
      added: [
        'Soạn bài, danh sách câu đã lấy (bấm số đầu dưới "Câu hỏi"): mỗi câu có nút Xoá cạnh nút Lưu. Bấm Xoá thì hỏi lại rồi bỏ câu đó khỏi bộ thẻ (có lịch sử như mọi lần lưu), số đã lấy/đã soạn tự cập nhật. Câu bị lưu trùng thì chỉ bỏ đúng bản đang bấm, giữ bản kia.',
        'Ô tìm trên đầu danh sách câu đã lấy: gõ là lọc ngay theo câu hỏi, lựa chọn, giải thích (không cần dấu, không phân biệt hoa thường), câu giữ nguyên số thứ tự; chữ đang sửa dở không mất.'
      ]
    }
  },
  {
    version: '0.7.51',
    date: '2026-12-30',
    title: 'Sửa lỗi mở Soạn bài, số câu hỏi đã lấy/đã soạn, nhãn Kệ Giải phẫu như chữ thường',
    status: 'production',
    changes: {
      improved: [
        'Kệ Giải phẫu, chế độ Điện thoại: chạm mở nhãn thì chữ hiện như bình thường (giống Cuộn dọc), không còn ô vàng có viền.',
        'Soạn bài, bước Câu hỏi: bỏ hai nút (xx) (yy) cạnh chữ "Câu hỏi", số câu nay ghi nhỏ bên dưới như thời gian của Chuẩn hoá, dạng "đã lấy/đã soạn" (vd 29/100: soạn 100 câu, lấy 29 câu vào bộ thẻ). Bấm số đầu xem các câu đã lấy để sửa, bấm số sau xem các câu đang soạn.'
      ],
      fixed: [
        'Soạn bài (app Mac): mở ra báo lỗi "Can\'t find variable: readSplit" do bản 0.7.50 lỡ xoá mất một dòng. Nay mở lại bình thường.'
      ]
    }
  },
  {
    version: '0.7.50',
    date: '2026-12-30',
    title: 'Soạn bài: câu hỏi đang soạn lưu thành file, Câu hỏi (xx) (yy)',
    status: 'production',
    changes: {
      fixed: [
        'Bộ câu hỏi: bộ nhớ nháp trên máy (localStorage, 5 MB) bị đầy nên câu Claude vừa tạo không ghi xuống máy, đóng Soạn bài là mất mà không báo. Nay câu nháp lưu ở kho lớn trên máy (IndexedDB), nháp cũ tự chuyển sang; không ghi được thì app báo ngay.',
        'Bấm Lưu: câu chỉ rời bản nháp khi đã vào bộ thẻ, đóng app giữa chừng không mất câu.',
        'Câu nháp đã có trong bộ thẻ tự bỏ khi mở Soạn bài, bấm Lưu lại không bị lưu trùng.',
        'Bỏ hai bản nhớ cũ của sự kiện ĐRL (~2,5 MB) làm đầy bộ nhớ.',
        'Sách dịch, kệ Giải phẫu, Cuộn dọc: hình rộng hơn màn hình (file đặt bề rộng tối thiểu cho mỗi hình). Nay hình và nhãn co vừa bề ngang.',
        'Kệ Giải phẫu, Điện thoại: trang đầu chương (mục lục) không che nhãn nữa; mở nhãn không phóng chữ to lên nữa.',
        'Bóng đèn Sách dịch: đang đọc thì chỉ hướng dẫn chế độ đang chọn (Cuộn dọc / Lật trang / Điện thoại); ở ngoài danh sách mới hiện hướng dẫn chung của kệ.',
        'Sách dịch: bấm Thêm chương hoặc Thay file trên app Mac, chọn file xong đôi khi không tải lên mà không báo gì. Nay lượt chọn không bị mất.'
      ],
      added: [
        'Bước Câu hỏi hiện "Câu hỏi (xx) (yy)": xx = câu đang soạn/kiểm, yy = câu đã đăng vào bộ thẻ. Bấm xx hiện các câu đang soạn, bấm yy hiện các câu đã đăng để sửa ngay tại chỗ (Lưu trên từng câu).',
        'Câu hỏi đang soạn là một ngăn dữ liệu riêng như Nội dung, Chuẩn hoá: lưu thành file "4. Câu hỏi đang soạn.md" trong thư mục bài (.soan-bai) trên Obsidian/Drive, máy vẫn giữ một bản phụ.'
      ]
    }
  },
  {
    version: '0.7.49',
    date: '2026-12-30',
    title: 'Soạn bài: ô Giải thích gọn như khung Chuẩn hoá',
    status: 'production',
    changes: {
      improved: [
        'Bộ câu hỏi: trong ô Giải thích, tên phần (vd "1. Lượng giá chủ quan") chỉ in đậm, bỏ số đầu; các gạch đầu dòng bên dưới về đúng cấp (chấm tròn đặc, cấp con vòng rỗng) giống khung Chuẩn hoá. Chữ lưu trong thẻ không đổi.'
      ]
    }
  },
  {
    version: '0.7.48',
    date: '2026-12-29',
    title: 'Soạn bài: ô Giải thích hiện đúng định dạng',
    status: 'production',
    changes: {
      fixed: [
        'Bước Bộ câu hỏi: ô Giải thích của thẻ trắc nghiệm hiện chữ md thô (dấu |, dòng "| --- |", thẻ <br>). Nay hiện bảng thật, xuống dòng trong ô, gạch đầu dòng, chữ đậm và công thức; bấm vào ô thì sửa chữ thô, bấm ra ngoài thì vẽ lại.',
        'Phòng học: phần giải thích có bảng cũng hiện thành bảng thật.'
      ]
    }
  },
  {
    version: '0.7.47',
    date: '2026-12-29',
    title: 'Soạn bài: cuộn lại được',
    status: 'production',
    changes: {
      fixed: [
        'Soạn bài (0.7.46) không cuộn được vì khung cao theo nội dung, tràn khỏi cửa sổ. Nay khung vừa đúng cửa sổ, phần bài cuộn như cũ.'
      ]
    }
  },
  {
    version: '0.7.46',
    date: '2026-12-29',
    title: 'Soạn bài: tràn kín cửa sổ, đầu hộp gọn hơn',
    status: 'production',
    changes: {
      changed: [
        'Soạn bài bỏ nền tối mờ và khung bo góc xung quanh, tràn kín cửa sổ app để rộng chỗ soạn bài.',
        'Đầu hộp xếp theo chỗ thật: đủ rộng thì tên bài, các bước và hàng nút nằm chung một hàng; thiếu chỗ thì tên bài ở trên, các bước và hàng nút ở dưới; hẹp hơn nữa mới chia 3 hàng. Nút và khoảng cách thu nhỏ lại để dễ nằm gọn một hàng.'
      ]
    }
  },
  {
    version: '0.7.45',
    date: '2026-12-28',
    title: 'Sách dịch: bóng đèn hướng dẫn đúng phần, phím ↑ ↓ cho sách hình',
    status: 'production',
    changes: {
      changed: [
        'Bóng đèn Sách dịch chỉ hướng dẫn phần đang xem: ngoài cùng, kệ Flash Cards, sách chữ hoặc kệ Giải phẫu, không còn gộp chung một bảng dài.',
        'Kệ Giải phẫu, chế độ Điện thoại: phím ↑ mở hết nhãn trang đang xem (bấm lần nữa che lại), phím ↓ mở lần lượt từng nhãn.'
      ]
    }
  },
  {
    version: '0.7.44',
    date: '2026-12-28',
    title: 'Sách dịch: nhãn mở ra chữ to dễ đọc',
    status: 'production',
    changes: {
      changed: [
        'Kệ Giải phẫu, chế độ Điện thoại: chạm mở nhãn thì chữ phóng lên cỡ dễ đọc (khoảng 15px trên màn hình, tính cả lúc phóng hình), luôn nằm trong khung hình; vùng chạm quanh mỗi ô che rộng hơn.'
      ]
    }
  },
  {
    version: '0.7.43',
    date: '2026-12-28',
    title: 'Sách dịch: phóng to hình Grays Atlas, hạ trang xuống giữa',
    status: 'production',
    changes: {
      changed: [
        'Sách hình (Grays Atlas), Lật trang và Điện thoại: hình chạm hai mép ngang (điện thoại dựng đứng) thì cả trang hạ xuống giữa màn hình, chừa chỗ thanh công cụ để luôn thấy tiêu đề trang; bỏ dòng "Vuốt ngang để xem hết hình" vì hình đã vừa khung.',
        'Sách hình (Grays Atlas), Lật trang và Điện thoại: phóng to hình để xem chi tiết. Điện thoại chụm / xoè hai ngón hoặc chạm đúp; máy tính bấm đúp, chụm bàn rê hoặc Ctrl + lăn chuột; kéo để dời hình. Lúc phóng, hình dùng cả trang; nhãn phóng theo và vẫn chạm để hiện được.'
      ]
    }
  },
  {
    version: '0.7.42',
    date: '2026-12-28',
    title: 'Sách dịch: hình Grays Atlas to hết trang',
    status: 'production',
    changes: {
      changed: [
        'Sách hình (Grays Atlas), Lật trang và Điện thoại: tự cắt lề trắng của trang gốc (giữ trọn hình và mọi nhãn), lề màn hình hẹp lại, nên hình phóng to hết chỗ trống. Ảnh và nhãn vẫn phóng cùng một tỉ lệ nên nhãn luôn đúng chỗ.',
        'Sách hình, Lật trang và Điện thoại: bỏ phần đầu chương, tiêu đề trang chữ nhỏ, lề trên dưới sát lại để hình to tối đa.'
      ]
    }
  },
  {
    version: '0.7.41',
    date: '2026-12-28',
    title: 'Sách dịch: trang Grays Atlas bung theo cửa sổ',
    status: 'production',
    changes: {
      changed: [
        'Sách dịch hình (Grays Atlas): Lật trang dùng hết bề rộng cửa sổ, hình to theo cỡ app/web; tiêu đề trang không còn bị che.',
        'Kệ Giải phẫu có thêm chế độ Điện thoại: mỗi lần một trang sách, nhãn chữ trên hình được che, chạm vào nhãn để hiện, chạm lần nữa để che lại.'
      ],
      fixed: [
        'Sách hình (Grays Atlas): Lật trang / Điện thoại trên app Mac (Safari) nhãn chú thích bị lệch khỏi đường chỉ và hình bị cắt; giờ hình giữ đúng tỉ lệ và co vừa trang.',
        'Sách chữ và sách hình: ẩn thanh Mục lục / Chỉnh sửa / Lưu có sẵn trong file vì trong khung đọc không bấm được (khung chặn script), trước đây còn che mất phần đầu trang.'
      ]
    }
  },
  {
    version: '0.7.40',
    date: '2026-12-28',
    title: 'Sách dịch: chỉ kệ Flash Cards đọc kiểu thẻ',
    status: 'production',
    changes: {
      changed: [
        'Sách dịch: kệ Flash Cards (Gray\'s, Netter) giữ kiểu đọc thẻ (che chú thích, chế độ Điện thoại); các kệ khác như Giải phẫu (Grays Atlas of Anatomy) và Phục hồi chức năng đọc như sách chữ, chỉ có Cuộn dọc và Lật trang.',
        'Sách dịch hình (Grays Atlas): Lật trang tách đúng từng trang sách gốc, hình co vừa khung (chương 1: 17 trang thay vì 34 mảnh cắt ngang hình).'
      ]
    }
  },
  {
    version: '0.7.39',
    date: '2026-12-27',
    title: 'Sách dịch: sửa dòng chữ bị cắt khi Lật trang',
    status: 'production',
    changes: {
      fixed: [
        'Kệ Phục hồi chức năng, chế độ Lật trang: vài đoạn ngay sau tiêu đề không còn bị cắt mất dòng ở mép trên trang.',
        'Trang sách của Admin: dòng ghi chú quyền đọc hiện đúng số chương User đọc được.'
      ]
    }
  },
  {
    version: '0.7.38',
    date: '2026-12-27',
    title: 'Sách dịch: User đọc nửa cuốn, kệ Phục hồi chức năng đọc như trang web',
    status: 'production',
    changes: {
      improved: [
        'Kệ Phục hồi chức năng: Cuộn dọc đọc như một trang web; Lật trang mỗi trang vừa một màn hình, điện thoại vuốt ngang, máy tính kéo chuột (hoặc phím ← →) để chuyển trang, bấm mục lục, hình, trích dẫn là tới đúng trang.'
      ],
      removed: [
        'Kệ Phục hồi chức năng: bỏ chế độ Điện thoại và hai nút chuyển trang (sách chữ không cần che chú thích).'
      ],
      changed: [
        'Sách dịch: tài khoản User đọc được nửa đầu mỗi cuốn (làm tròn lên, ít nhất 2 chương), trước chỉ 2 chương. Gray\'s 11 chương → 6, Netter 7 chương → 4. Khách vẫn đọc chương 1, Member đọc hết.'
      ]
    }
  },
  {
    version: '0.7.37',
    date: '2026-12-26',
    title: 'Sách dịch: đủ số trên hình Netter, nút co vừa trang',
    status: 'production',
    changes: {
      added: [
        'Sách dịch: nút "Co vừa trang" ở góc trên bên trái (Cuộn dọc, Điện thoại), mỗi trang thu nhỏ vừa khít màn hình.'
      ],
      fixed: [
        'Netter: số đứng một mình trong ô vuông (như 3, 1) trước bị sót; giờ tìm từng ô rồi đọc riêng nên gần đủ số. Hình không đọc được số nào vẫn ẩn trang chữ ở chế độ Điện thoại, tên liệt kê dưới hình.'
      ]
    }
  },
  {
    version: '0.7.36',
    date: '2026-12-26',
    title: 'Sách dịch: chế độ Điện thoại cho bộ Netter',
    status: 'production',
    changes: {
      improved: [
        'Netter Flash Cards: gắn số chú thích lên hình cả 7 chương, chế độ Điện thoại chạm vào số là hiện tên như bộ Gray\'s.',
        'Netter chương 1 (danh sách đáp án chia cột) giờ cũng che được tên ở chế độ Lật trang và Điện thoại.'
      ]
    }
  },
  {
    version: '0.7.35',
    date: '2026-12-26',
    title: 'Sách dịch: ô che gọn trên Safari, bỏ số đọc dư',
    status: 'production',
    changes: {
      fixed: [
        'Sách dịch – chế độ Điện thoại: ô che gọn giờ chạy cả trên Safari, iPhone và app Mac (trước chỉ đúng trên Chrome).',
        'Bỏ số đọc dư trên hình: "12" từng bị đọc thêm thành "1" và "2" riêng nên có ô tên sai chỗ; "3" và "6" đứng sát nhau được ghép lại thành 36. Gắn lại 11 chương Gray\'s.'
      ]
    }
  },
  {
    version: '0.7.34',
    date: '2026-12-26',
    title: 'Sách dịch: băng che gọn, không chồng nhau',
    status: 'production',
    changes: {
      improved: [
        'Sách dịch – chế độ Điện thoại: lúc che, băng chỉ là ô nhỏ đều nhau đặt đúng giữa con số (rộng theo số chữ số) nên hình dày số không còn chồng lên nhau; chạm vào mới bung ra tên.'
      ]
    }
  },
  {
    version: '0.7.33',
    date: '2026-12-26',
    title: 'Sách dịch: gắn đủ số lặp lại, mở lại chương không tải lại',
    status: 'production',
    changes: {
      fixed: [
        'Sách dịch – chế độ Điện thoại: hình có hai bản vẽ dùng lại cùng số (vd tủy sống có số 2, 3 ở cả hai hình) giờ gắn tên ở mọi chỗ, không chỉ chỗ đầu. Đã gắn lại 11 chương Gray\'s.',
        'Sách dịch: chương đã mở một lần được giữ lại trên máy cả ở nơi không có bộ nhớ đệm của trình duyệt (dự phòng bằng IndexedDB, nhất là app Mac), mở lại không phải tải lại.'
      ]
    }
  },
  {
    version: '0.7.32',
    date: '2026-12-26',
    title: 'Sách dịch: chế độ Điện thoại chỉ còn trang hình',
    status: 'production',
    changes: {
      improved: [
        'Sách dịch – chế độ Điện thoại: bỏ trang chữ (trang đáp án), chỉ còn trang hình cho gọn. Số nào chưa gắn được lên hình thì liệt kê ngắn ngay dưới hình, cũng có băng che.'
      ]
    }
  },
  {
    version: '0.7.31',
    date: '2026-12-26',
    title: 'Sách dịch: chế độ đọc Điện thoại',
    status: 'production',
    changes: {
      added: [
        'Sách dịch: thêm chế độ đọc "Điện thoại" (mặc định trên điện thoại): tên chú thích nằm ngay chỗ số trên hình, chạm vào băng để xem. Số nào chưa gắn được lên hình thì vẫn nằm trong danh sách đáp án (cũng có băng che).',
        'Công cụ scripts/gan-so-hinh.mjs: đọc vị trí số trên hình bằng Apple Vision (chạy trên Mac) và ghi vào file chương trước khi tải lên.'
      ],
      improved: [
        'Sách dịch: chỉ điện thoại mới tự phóng toàn màn hình và ẩn thanh công cụ khi đọc; máy tính giữ nguyên như cũ.'
      ]
    }
  },
  {
    version: '0.7.30',
    date: '2026-12-26',
    title: "Sách dịch: bộ Gray's, đọc toàn màn hình, lật trang ngang trên điện thoại",
    status: 'production',
    changes: {
      improved: [
        "Sách dịch – Lật trang: băng che chú thích chạy được cả với sách kiểu Gray's Flash Cards (danh sách đáp án đánh số), không chỉ Netter. Phím ↑ ↓ cũng dùng được.",
        'Thêm nhiều chương một lúc: tự xếp theo số đầu tên file (1, 2, … 10, 11) và lấy tên chương từ tên file (vd "8. Đầu và cổ.html" → Đầu và cổ).',
        'Bấm đọc chương là tự phóng toàn màn hình, ẩn thanh công cụ cho chỉ còn sách (rê chuột lên mép trên hoặc chạm chỗ trống để hiện lại). App Mac phóng cả cửa sổ.',
        'Lật trang trên điện thoại: tự chuyển sang ngang để xem 2 trang (Android khoá ngang được thì khoá, iPhone thì xoay khung sách, anh cầm ngang máy). Máy tính có cửa sổ nằm ngang cũng hiện 2 trang.',
        'Nhận biết người dùng đang dùng điện thoại hay máy tính (iPad tính là máy tính).',
        'Nút bóng đèn góc dưới bên phải: bấm để xem hướng dẫn sử dụng và phím tắt.'
      ]
    }
  },
  {
    version: '0.7.29',
    date: '2026-12-26',
    title: 'Ảnh giảng viên Khoa Phục hồi chức năng và ngành Y khoa',
    status: 'production',
    changes: {
      added: [
        'Thêm ảnh 8 giảng viên Khoa Kỹ thuật Phục hồi chức năng (lấy từ trang hiu.vn): thầy Vĩnh, cô Hương, thầy Phát, cô Nhi, thầy Duy, cô Thảo, thầy Hiệp, cô Hon. Rê hoặc bấm tên giảng viên trong Thư viện để xem.',
        'Thêm ảnh 53 thầy cô ngành Y khoa (trang hiu.vn): 21 thầy cô đã có trong Thư viện hiện ảnh ngay, những thầy cô khác sẽ tự hiện ảnh khi được thêm tên vào học phần.',
        'Thêm ảnh thầy Giảng Viên Trúc, cô Giảng Viên Thanh (Anh văn) và cô Giảng Viên Hà (Hóa học).',
      ],
      improved: [
        'Ảnh cô Diệp, cô Như, thầy Nhật đổi sang ảnh chân dung mới trên trang khoa.',
      ],
    },
  },
  {
    version: '0.7.28',
    date: '2026-12-26',
    title: 'Bảng ĐRL gọn hơn, thẻ buổi học dễ nhìn hơn',
    status: 'production',
    changes: {
      improved: [
        'Bảng xếp hạng ĐRL không hiện những bạn còn 30/100 trở xuống.',
        'Thẻ buổi học: chữ "Lý thuyết" nằm giữa các dòng tên bài.',
        'Rê chuột vào tên môn học hoặc tên giảng viên thì cả tên lẫn số buổi cùng phóng to.',
      ],
    },
  },
  {
    version: '0.7.27',
    date: '2026-12-25',
    title: 'Bảng xếp hạng ĐRL không còn trống',
    status: 'production',
    changes: {
      fixed: [
        'Bảng xếp hạng ĐRL trống với mọi người khi bảng chung chưa được tạo: giờ User/Member đọc thẳng sổ điểm trong lúc chờ.',
      ],
    },
  },
  {
    version: '0.7.26',
    date: '2026-12-25',
    title: 'Bảng xếp hạng ĐRL đọc một lần',
    status: 'production',
    changes: {
      improved: [
        'Member, User và Khách cùng đọc một bảng xếp hạng ĐRL có sẵn (1 lượt đọc mỗi lần mở thay vì đọc từng người); điểm của mình vẫn hiện số mới nhất.',
      ],
    },
  },
  {
    version: '0.7.25',
    date: '2026-12-25',
    title: 'User và Khách xem cả hai bảng xếp hạng',
    status: 'production',
    changes: {
      added: [
        'User và Khách thấy Bảng xếp hạng ĐRL ở tab Sự kiện, Bảng xếp hạng chung chuyển sang tab Lịch học (khung bên phải), giống Member.',
      ],
      improved: [
        'User tự cập nhật điểm ĐRL của mình lên bảng khi tick, không phải đợi Admin mở bảng.',
        'Khách chỉ thấy tên lót + tên, tổng điểm và xếp loại (bản rút gọn máy chủ tự ghi lại mỗi khi có điểm đổi).',
      ],
    },
  },
  {
    version: '0.7.24',
    date: '2026-12-25',
    title: 'Hướng dẫn các mục ĐRL tự thêm',
    status: 'production',
    changes: {
      improved: [
        'Khung Điểm rèn luyện: phần hướng dẫn thêm danh sách các mục người dùng tự thêm (Tiêu chí 1, 2, 5, Điểm thưởng) để tổng điểm chính xác hơn.',
      ],
    },
  },
  {
    version: '0.7.23',
    date: '2026-12-25',
    title: 'Cập nhật ĐRL: kiểm tra trước, quét xong tự tắt Cốc Cốc',
    status: 'production',
    changes: {
      improved: [
        'Bấm Cập nhật sự kiện ĐRL (app Mac): app kiểm tra trước Cốc Cốc (đã cài, chưa mở kiểu thường), tiện ích MyHome (đã cài, không bị tắt), Haiku, thư mục Tải về và sổ ĐRL. Ổn hết thì hỏi "Cập nhật ngay / Huỷ cập nhật"; chưa ổn thì có dấu ✗, bấm chữ đậm để app sửa giúp (Cốc Cốc đang mở kiểu thường thì tắt rồi mở lại chạy ẩn, mở trang tiện ích, tạo thư mục, mở Danh sách CLB…) rồi kiểm tra lại.',
        'Quét xong (có file kết quả) app tự tắt hẳn Cốc Cốc.',
        'Sự kiện đã tick "Không hiện, sự kiện trùng": lần quét sau bài đăng lại / bài cập nhật của sự kiện đó cũng tự ẩn, không phải tick lại.'
      ],
    },
  },
  {
    version: '0.7.22',
    date: '2026-12-25',
    title: 'Chỉnh sự kiện: Vẫn hiện / Không hiện (trùng)',
    status: 'production',
    changes: {
      improved: [
        'Hộp Chỉnh sự kiện ĐRL (Admin): ô "Bỏ qua" thành 2 ô chọn một: "Vẫn hiện, ở lịch sự kiện" (bài không ghi rõ, Member tự quyết) và "Không hiện, sự kiện trùng" (ẩn khỏi lịch và không tính điểm với mọi người; Admin bấm "Hiện … sự kiện đã ẩn" để bỏ tick).'
      ],
    },
  },
  {
    version: '0.7.21',
    date: '2026-12-25',
    title: 'Sổ ĐRL điền lại nội dung bài cũ',
    status: 'production',
    changes: {
      improved: [
        'Sổ ĐRL: bài cũ chép từ database (chỉ có chữ không dấu, không link) được điền lại nội dung đầy đủ và link từ các file quét cũ trong Lần quét, nên Danh sách CLB › Xem hiện tên bài có dấu và bấm mở được bài.'
      ],
    },
  },
  {
    version: '0.7.20',
    date: '2026-12-25',
    title: 'Bảng ĐRL có cả User, sổ ĐRL trên máy, lịch HIU chỉ qua tiện ích',
    status: 'production',
    changes: {
      added: [
        'Quản trị: bảng tài khoản thêm cột Ngày tham gia và ĐRL (tổng điểm rèn luyện học kì hiện tại của User/Member).',
        'Bảng xếp hạng ĐRL mặc định hiện 5 người dẫn đầu; bấm "Xem cả bảng" để mở hết (nhớ trạng thái).',
        'Phòng khách › Sự kiện (Admin, app Mac): nút Danh sách CLB mở danh sách CLB quét ĐRL (sửa tên, link, tạm tắt, thêm, xoá), lưu trong sổ ĐRL thay cho trang Danh sách CLB của Google Sheet. Ngoài cùng chỉ có tick Quét, Tổng (số bài có điểm rèn luyện, không tính recap và hỗ trợ truyền thông) và Xem (các bài của CLB, mới nhất trước); sửa, thêm, xoá nằm trong Cài đặt',
      ],
      improved: [
        'Bảng xếp hạng ĐRL tính cả User (trước chỉ có Member), nên tài khoản mới tạo có tick ĐRL cũng lên bảng.',
        'Tài khoản thử nghiệm của Admin (vd "Hoàng Member") lên lại cả hai bảng xếp hạng như mọi người.',
        'Quét ĐRL (tiện ích 1.5.1): cửa sổ quét rộng 400px (trước 200px, quá nhỏ); chọn N bài sau một lần quét "Tới 2 bài cũ" thì lần sau theo đúng N bài.',
        'Quy trình quét ĐRL mới (một nút Cập nhật, app Mac): app tạo thư mục MyHome/Điểm rèn luyện, giữ sổ DiemRenLuyen.json (danh sách CLB + mọi bài đã quét, nội dung đầy đủ), nhập trước các file quét còn sót, mở Cốc Cốc cho tiện ích quét tới khi gặp 2 bài cũ (gửi 8 bài mới nhất mỗi CLB), chuyển file kết quả vào Lần quét/ tên "16h20 25.12.2026.json", chỉ bài có key ĐRL gửi Haiku. Sự kiện vẫn lên database cho web.',
        'Sổ ĐRL được sao lưu lên Drive cùng bản sao lưu hằng đêm.',
        'Tên và nội dung sự kiện ĐRL viết bằng chữ kiểu Facebook (𝗛𝗔𝗣𝗣𝗬, 𝚌𝚘𝚍𝚎) hiện thành chữ thường, dễ đọc và tìm.',
        'Quét ĐRL: bài trùng (CLB khác đăng lại, bài đã có sự kiện) vẫn ghi vào sổ, để lần sau tiện ích dừng sớm đúng chỗ ở CLB đó; bản Local chỉ chép file quét, để lại Tải về cho bản chính thức.',
      ],
      removed: [
        'Lịch HIU chỉ còn lấy bằng tiện ích MyHome (biểu tượng MyHome › Cập nhật TKB): bỏ nút dấu trang "Lấy lịch HIU" và ô "Dùng file timetable.json" trong hộp Cập nhật lịch.',
        'Bỏ hẳn đường đọc sự kiện ĐRL từ Google Sheet cũ (web đọc database từ 11/12); sửa các chú thích còn nhắc sheet cũ.',
        'Tiện ích 1.6.0: bỏ quét tay (mục "Lấy bài viết mới", cài đặt số bài, tốc độ, Quét lại, Xuất); tiện ích không đọc Google Sheet, không tự nhớ bài.',
      ],
    },
  },
  {
    version: '0.7.19',
    date: '2026-12-25',
    title: 'Bảng xếp hạng gọn và đúng người hơn',
    status: 'production',
    changes: {
      fixed: [
        'Bảng xếp hạng chung và Bảng xếp hạng ĐRL không còn hiện tài khoản thử nghiệm của Admin (vd "Hoàng Member").',
        'Bảng xếp hạng ĐRL: người bị hạ khỏi Member hoặc bị khoá được bỏ khỏi bảng ngay khi Admin đổi vai; Admin mở bảng cũng tự dọn điểm cũ.',
      ],
      improved: [
        'Bảng xếp hạng ĐRL ghi tên lót + tên giống bảng chung (vd "Thanh Hoàng"), không còn biệt danh trong ngoặc.',
        'Bảng xếp hạng ĐRL: cửa sổ hẹp thì học kì xuống một dòng riêng, tiêu đề không bị bẻ đôi.',
      ],
    },
  },
  {
    version: '0.7.18',
    date: '2026-12-24',
    title: 'Member xem Bảng xếp hạng ĐRL, nhãn sự kiện ở cột ngày',
    status: 'production',
    changes: {
      added: [
        'Phòng khách › Sự kiện (Member): giống Admin, khung Điểm rèn luyện chỉ còn học kì hiện tại, bên dưới là Bảng xếp hạng Điểm rèn luyện của các Member. Mỗi Member tự gửi tổng ĐRL của mình lên bảng khi mở tab Sự kiện; Admin mở bảng thì gửi bù cho Member chưa mở.',
      ],
      improved: [
        'Thẻ sự kiện ĐRL: nhãn "Sắp bắt đầu" / "Đang diễn ra" / "Cập nhật" chuyển xuống cột ngày, dưới thứ (chỗ còn trống), tiêu đề và các nhãn điểm gọn hơn.',
        'Phòng khách › Lịch học (Member): Bảng xếp hạng chung (Chăm chỉ / Kỉ luật / Bền bỉ) chuyển vào khung bên phải, dưới Deadline. Tab Sự kiện của Member không còn bảng này ở cuối trang.',
      ],
    },
  },
  {
    version: '0.7.17',
    date: '2026-12-24',
    title: 'Chạm nhanh trên thẻ trắc nghiệm',
    status: 'production',
    changes: {
      improved: [
        'Phòng học, thẻ trắc nghiệm: đã chọn đúng (xanh) thì chạm bất kì chỗ nào trong vùng các ý chọn là chấm Được; đã chọn sai (đỏ) thì chạm vào đó là chấm Khó.',
        'Chạm khoảng trống dưới các ý chọn (trên hàng nút chấm) là Hiện đáp án đúng; chạm lần nữa là chấm Khó. Đã chọn một ý rồi thì chạm khoảng trống cũng chấm như chạm vùng ý chọn.',
      ],
    },
  },
  {
    version: '0.7.16',
    date: '2026-12-24',
    title: 'Quét ĐRL chạy phía sau, Bảng xếp hạng ĐRL',
    status: 'production',
    changes: {
      added: [
        'Phòng khách › Sự kiện (Admin): khung Điểm rèn luyện chỉ còn học kì hiện tại; bên dưới là Bảng xếp hạng Điểm rèn luyện, gồm tên và tổng ĐRL học kì hiện tại của từng Member theo phần theo dõi ĐRL họ tự tick, tự nhập.',
      ],
      improved: [
        'Quét ĐRL (tiện ích 1.5.0): cửa sổ quét mở phía sau, không giành chuột và bàn phím, không tự nhảy lên trên nữa. Cửa sổ quét bị các cửa sổ khác che vẫn quét được, chỉ đừng thu nhỏ nó xuống Dock.',
        'Nút Cập nhật ĐRL mở Cốc Cốc kèm công tắc quét phía sau. Cốc Cốc đang mở sẵn mà chưa có công tắc thì app báo; biểu tượng "Cốc Cốc (quét ĐRL)" trong thư mục Ứng dụng mở lại Cốc Cốc đúng kiểu.',
        'Trang "Lấy bài viết mới": cửa sổ quét sát lề trái, hẹp 200px; số bài mặc định "Tới 2 bài cũ" (tiện ích tự nhớ bài mới nhất của từng CLB, lần đầu mỗi CLB quét 20 bài); quét xong tự lưu file vào Tải về và hiện thông báo.',
      ],
    },
  },
  {
    version: '0.7.15',
    date: '2026-12-23',
    title: 'Đề trắc nghiệm không bị nhân đôi ở Phòng học',
    status: 'production',
    changes: {
      fixed: [
        'Soạn bài đề trắc nghiệm: Chuẩn hoá không tạo bộ "<bài>. Ôn luyện" nữa, các câu chỉ vào Bộ câu hỏi khi anh bấm "Tạo câu hỏi". Trước đây cùng một đề vào cả hai bộ nên Phòng học ra gấp đôi số câu.',
      ],
    },
  },
  {
    version: '0.7.14',
    date: '2026-12-23',
    title: 'Khung hẹp gọn gàng hơn, Soạn bài đề trắc nghiệm',
    status: 'production',
    changes: {
      improved: [
        'Soạn bài: khi thu hẹp cửa sổ, đầu hộp xếp lại thành hàng tên bài + nút đóng, bên dưới là các bước và hàng nút. Đồng hồ chạy dưới bước không còn bị nút "Tạo câu hỏi" đè lên.',
        'Thư viện: khung hẹp thì hàng icon tài nguyên xuống dưới tên bài, tên bài không còn bị bóp thành một chữ mỗi dòng.',
        'Soạn bài đề trắc nghiệm: Chuẩn hoá nhận ra đề toàn câu hỏi, mỗi câu có dòng Lời giải dưới Đáp án, câu cách câu một dòng trống; đáp án em tự chọn ghi "Đáp án: A.."; nguồn đã có đáp án vẫn kiểm lại, thấy sai hay có vấn đề thì có dòng đỏ "Cần kiểm tra" để anh xem tay.',
        'Đề trắc nghiệm: bấm "Tạo câu hỏi" là chuyển thẳng các câu đã chuẩn hoá sang Bộ câu hỏi (Lời giải thành Giải thích), không cần Claude soạn lại. App báo câu nào còn dòng "Cần kiểm tra".',
      ],
    },
  },
  {
    version: '0.7.13',
    date: '2026-12-23',
    title: 'Soạn bài: bấm Esc để đóng hộp',
    status: 'production',
    changes: {
      fixed: [
        'Soạn bài: bấm Esc đóng hộp, kể cả khi đang gõ trong khung Nội dung / Chuẩn hoá. Phần đang sửa được lưu (Obsidian, Google Docs) trước khi đóng.',
      ],
    },
  },
  {
    version: '0.7.12',
    date: '2026-12-23',
    title: 'Cập nhật sự kiện ĐRL: quét đủ bài, không ghi đè phần Admin đã sửa',
    status: 'production',
    changes: {
      fixed: [
        'Bài ghi khoảng ngày ("từ 17/12 đến hết 25/12") mà Haiku để trống ngày bắt đầu: app tự lấy ngày đầu khoảng; prompt Haiku dặn rõ cách lấy ngày cho bài đăng ký / mở đơn.',
        'Bài viết toàn chữ đậm kiểu 𝐍𝐔𝐂 𝟐𝟎𝟐𝟔 không còn bị coi là bài mới mỗi lần quét; bài cùng link với bài đã có luôn là bài cũ.',
        'Sự kiện đã có không bị ghi đè khi quét lại: giữ nguyên số điểm, tiêu chí, ngày, Bỏ qua Admin đã sửa.',
        'Tên sự kiện chữ đậm không còn bị cắt hỏng thành dấu "�".',
        'Haiku lỗi hoặc bỏ sót bài: bài để chờ, lần Cập nhật sau gửi lại (không còn thành "Cần điền" hàng loạt).',
      ],
      improved: [
        'Tiện ích quét (bản 1.4.0): app gửi danh sách bài đã có, mỗi CLB quét tới khi gặp 2 bài cũ liên tiếp (tối đa 20 bài) nên không sót bài khi lâu không cập nhật.',
        'Nút Cập nhật hiện "Đang mở Cốc Cốc…" ngay, đồng hồ chờ tính từ lúc bấm; lúc chờ chỉ xem tên và giờ file, không đọc cả file mỗi 5 giây.',
        'Haiku đọc thêm các đoạn có chữ điểm rèn luyện / ngày tháng ở cuối bài dài; tiện ích giữ tối đa 8000 chữ mỗi bài (trước 4000).',
        'Kho bài đã quét tự bỏ bài đăng cũ hơn khoảng 6 tháng.',
      ],
      removed: [
        'Bỏ đường quét cũ qua web trong tiện ích (drl-bg.js), không còn dùng từ 0.6.55.',
      ],
    },
  },
  {
    version: '0.7.11',
    date: '2026-12-23',
    title: 'Sự kiện ĐRL: nhận ra một sự kiện do nhiều CLB cùng đăng',
    status: 'production',
    changes: {
      improved: [
        'Nút Cập nhật sự kiện ĐRL: bài cùng tên sự kiện, cùng ngày, cùng tiêu chí và số điểm với sự kiện đã có (kể cả do CLB khác đăng, kể cả tên viết chữ đậm kiểu 𝐆𝐈𝐀́𝐍𝐆 𝐒𝐈𝐍𝐇) là trùng, không tạo sự kiện mới.',
        'Bài chưa chắc trùng (thiếu ngày / điểm / tiêu chí, ngày lệch vài hôm, tên gần giống) được Haiku đọc so với sự kiện đã có: trùng thì bỏ qua, khác thì lưu, chưa rõ thì lưu và đưa vào mục Cần điền với ghi chú "Nghi trùng" kèm link để anh xem.',
        'Mục Cần điền: bài nghi trùng có link "Bài này" và "Bài nghi trùng" mở ở tab mới để so. Báo cáo sau khi Cập nhật có thêm số bài trùng CLB khác, Haiku xác nhận trùng, nghi trùng.',
      ],
    },
  },
  {
    version: '0.7.10',
    date: '2026-12-23',
    title: 'Soạn bài: sửa bảng, thêm / xoá dòng và cột; câu hỏi giúp nhớ đủ danh sách',
    status: 'production',
    changes: {
      added: [
        'Soạn bài: nút Bảng ở thanh định dạng phía dưới chèn bảng 3 × 3 ngay dưới dòng đang đứng.',
        'Đứng trong ô bảng: thanh dưới hiện công cụ Thêm dòng trên / dưới, Thêm cột trái / phải, Xoá dòng, Xoá cột, Xoá bảng; chuột phải vào ô cũng ra các lệnh này. ⌘Z hoàn tác từng bước.',
      ],
      improved: [
        'Trong ô bảng: Tab sang ô kế (ô cuối thì thêm dòng), Shift+Tab về ô trước, mũi tên lên / xuống đi giữa các hàng và ra khỏi bảng, Enter xuống dòng trong ô, dấu | gõ trong ô không làm vỡ bảng.',
        'Backspace / Delete và bôi đen nhiều ô không còn phá khung bảng hay gộp ô với dòng ngoài bảng.',
        'Soạn bài, prompt Tạo câu hỏi: ý dạng danh sách (từ 3 mục) có 1 câu Liệt kê (lựa chọn là các danh sách đủ mục) rồi các câu điền khuyết, mỗi mục được để trống ít nhất một lần, để nhớ đúng và đủ.',
        'Soạn bài, prompt Tạo câu hỏi: chuỗi bước (quy trình, cơ chế) hỏi bằng câu điền bước còn thiếu "A → … → C", mỗi bước được để trống ít nhất một lần.',
      ],
      removed: [
        'Soạn bài, prompt Tạo câu hỏi: bỏ dạng Liệt kê tổ hợp "(1), (2) và (4)" và dạng Sắp xếp trình tự chọn thứ tự số. Đã Lưu prompt riêng thì bấm "Về mặc định" để dùng bản mới.',
      ],
    },
  },
  {
    version: '0.7.9',
    date: '2026-12-23',
    title: 'Mở web là vào thẳng Phòng khách; Soạn bài: Enter và xoá dòng như Google Docs',
    status: 'production',
    changes: {
      improved: [
        'Mở web (hoặc Rời nhà) là vào thẳng Phòng khách với vai Guest, không còn màn đăng nhập. Bấm nút "Guest" trên thanh đầu trang để đăng kí hoặc đăng nhập bằng Google (chỉ Gmail).',
      ],
      removed: [
        'Bỏ màn chào "Tiếp tục với Google / Ghé thăm chút thôi" và ảnh nền của nó (mở web nhẹ hơn).',
      ],
      fixed: [
        'Soạn bài (app Mac): Enter ở cuối một dòng gạch đầu rồi gõ chữ thì chữ chạy sang dòng dưới, để lại gạch đầu rỗng. Giờ chữ nằm đúng dòng mới.',
        'Soạn bài: Backspace ở đầu dòng gạch đầu lần đầu chỉ bỏ dấu chấm (dòng con thì lùi một cấp), lần sau mới nối lên dòng trên; không còn dính dòng hay để lại chấm rỗng.',
        'Soạn bài: Delete ở cuối dòng nối dòng dưới lên gọn gàng; bôi đen nhiều dòng rồi xoá, gõ đè hoặc Enter không còn để lại gạch đầu rỗng.',
      ],
    },
  },
  {
    version: '0.7.8',
    date: '2026-12-23',
    title: 'Phòng tập chỉ còn Tính nhẩm và Giải phẫu; Cài đặt Phòng tập trong menu Admin',
    status: 'production',
    changes: {
      added: [
        'Menu Admin có mục "Cài đặt Phòng tập": mở thẳng danh sách câu đã lưu để sửa hoặc xoá câu.',
      ],
      removed: [
        'Phòng tập bỏ 4 khối Chức năng, Vận động, Hình ảnh, Sinh lý; các môn này học ở Phòng học như bài thường.',
      ],
    },
  },
  {
    version: '0.7.7',
    date: '2026-12-22',
    title: 'Phòng tập: thêm khối Vận động và Hình ảnh, Giải phẫu chức năng gọn thành Chức năng',
    status: 'production',
    changes: {
      improved: [
        'Phòng tập: khối "Giải phẫu chức năng" gọn tên thành "Chức năng" (hỏi từng cơ: nguyên ủy, bám tận, thần kinh, chức năng); 4 vùng và câu hỏi cũ giữ nguyên.',
      ],
      added: [
        'Phòng tập: khối Vận động (Chi trên, Chi dưới, Cột sống, Dáng đi), hỏi theo động tác: cơ chủ vận, trợ vận, đối vận, cố định.',
        'Phòng tập: khối Hình ảnh cho chẩn đoán hình ảnh (X quang, CT, MRI, Siêu âm), chỉ có câu kèm ảnh như Giải phẫu.',
        'Phòng tập: cạnh mỗi khối có dòng chữ mờ nói khối đó học gì.',
      ],
    },
  },
  {
    version: '0.7.6',
    date: '2026-12-22',
    title: 'Theo dõi ĐRL: sự kiện xếp theo thứ tự tick Đã tham gia',
    status: 'production',
    changes: {
      improved: [
        'Khung Điểm rèn luyện: trong mỗi mục, sự kiện tick "Đã tham gia" sau thì nằm dưới. Các dấu tick cũ (chưa lưu giờ tick) nằm trên, theo ngày sự kiện.',
      ],
    },
  },
  {
    version: '0.7.5',
    date: '2026-12-22',
    title: 'Phòng khách: nhóm sự kiện đã thu gọn giữ nguyên khi tick',
    status: 'production',
    changes: {
      fixed: [
        'Phòng khách › Sự kiện: thu gọn nhóm "Sắp diễn ra" (hoặc nhóm khác) rồi tick ô ở sự kiện thì nhóm đó không còn tự sổ xuống.',
      ],
    },
  },
  {
    version: '0.7.4',
    date: '2026-12-22',
    title: 'Đề xuất sửa câu hỏi Phòng tập, chống gian lận bảng xếp hạng, gói câu hỏi không kèm đáp án, chỉ nhận Gmail',
    status: 'production',
    changes: {
      added: [
        'Admin thấy cảnh báo trong Cài đặt Phòng tập khi gói câu hỏi của một chương lớn hơn 800 KB (tối đa 1.024 KB).',
        'Phòng tập: tài khoản đã đăng nhập (User, Member, Mod) thấy bút chì ở câu đang làm để đề xuất sửa câu hỏi, lựa chọn hoặc đáp án đúng. Đang sửa thì đồng hồ dừng. Admin mở "đề xuất sửa câu hỏi chờ duyệt" ở màn chọn bài, bấm duyệt thì câu được sửa ngay.',
      ],
      improved: [
        'Chỉ Admin sửa thẳng câu hỏi Phòng tập. Mod chuyển sang gửi đề xuất.',
        'Lửa do máy chủ tính mỗi đêm từ lịch học, web không tự ghi số lửa được nữa. Mỗi ngày lửa tăng nhiều nhất 1.',
        'App Mac chỉ chạy code đóng gói sẵn trong app (bật lớp bảo vệ CSP).',
        'Soạn bài dùng Opus 5.6 và Sonnet 5.6.',
        'Chỉ nhận đăng kí bằng tài khoản Gmail (@gmail.com). Email khác báo "My Home chỉ hỗ trợ đăng nhập bằng tài khoản Gmail". Tài khoản đã có và tài khoản con không ảnh hưởng.',
        'Bảng xếp hạng và lửa lấy số thẻ, số phút từ bản ghi có máy chủ kiểm giờ: mỗi lần ghi không tăng quá thời gian thật đã trôi, tối đa 16 giờ mỗi ngày, nên không tự sửa số được nữa. Học 2 máy, học qua nửa đêm, tắt máy đột ngột vẫn được tính.',
        'Phòng thi đấu cũ hơn 1 ngày tự xoá mỗi đêm. Tài khoản bị tạm ngưng không mở được phòng.',
      ],
      fixed: [
        'Thi đấu: dữ liệu phòng không còn chứa sẵn đáp án đúng, đáp án chỉ gửi ra lúc hiện kết quả.',
        'Phòng tập: gói câu hỏi công khai không còn kèm đáp án. Web hỏi đáp án ở máy chủ trước vài câu nên bấm vẫn chấm ngay; mạng lỗi thì báo và cho thử lại, không chấm sai. Câu đang có trong một ván thi đấu thì không ai khác lấy được đáp án cho tới khi ván kết thúc.',
        'Phòng tập: mỗi tài khoản làm tối đa 1500 câu mỗi ngày (tính cả câu ở phòng thi đấu mình mở), Khách 2000 câu mỗi địa chỉ mạng; Admin không giới hạn. Hết thì báo "Hôm nay đã luyện quá nhiều câu, mai học tiếp nhé."',
        'Học quá nhanh bị khoá 24 giờ: các thẻ học hợp lệ trước đó được lưu xong rồi mới khoá.',
      ],
      removed: [
        'Code cũ không còn dùng: khoá Gemini, đường ghi Google Sheet ĐRL, các file tạm.',
      ],
    },
  },
  {
    version: '0.7.3',
    date: '2026-12-21',
    title: 'Câu liệt kê tổ hợp xuống dòng từng mệnh đề; phím ↓ đi tiếp sau câu vừa Lưu',
    status: 'production',
    changes: {
      improved: [
        'Câu trắc nghiệm liệt kê tổ hợp "… sau đây? (1) … (2) …" viết ngang nay tự xuống dòng: dòng câu hỏi, rồi mỗi mệnh đề (1), (2)… một dòng. Áp dụng cho câu Claude mới tạo, câu đang soạn trong tab Câu hỏi (Lưu là lưu bản đã xuống dòng) và thẻ đã nạp ở Phòng học. Lựa chọn kiểu "(1), (2) và (3)" giữ nguyên.',
      ],
      fixed: [
        'Tab Câu hỏi: Lưu hoặc Bỏ một câu xong, bấm ↓ không còn nhảy về câu 1 mà hiện câu ngay sau câu vừa lưu, ↑ hiện câu ngay trước; câu vừa lưu là câu cuối thì chọn câu liền trước.',
      ],
    },
  },
  {
    version: '0.7.2',
    date: '2026-12-21',
    title: 'Soạn bài: bước "Câu hỏi" có số thứ tự và phím ↑ ↓; Phòng học thu gọn khung hướng dẫn',
    status: 'production',
    changes: {
      improved: [
        'Hộp Soạn bài: bước "Bộ câu hỏi" đổi tên thành "Câu hỏi".',
        'Tab Câu hỏi: mỗi câu có số thứ tự nhỏ trước nhãn loại thẻ để anh định vị (chỉ hiện, không lưu vào đâu; Bỏ / Lưu câu thì số tự đánh lại).',
        'Tab Câu hỏi: phím ↓ chọn câu tiếp theo, ↑ quay lại câu trước — câu được tô viền, cuộn ra giữa, khung trái tô phần nguồn. Đang gõ trong ô chữ thì phím mũi tên vẫn như thường.',
        'Phòng học: khung hướng dẫn dưới đáp án mặc định thu gọn thành một thanh nhỏ chữ xám mờ "Hướng dẫn (bấm để mở)" kèm nhãn thẻ; bấm để mở / thu. Mỗi thẻ mới lại thu gọn.',
      ],
    },
  },
  {
    version: '0.7.1',
    date: '2026-12-21',
    title: 'Soạn bài: nút ↻ Cập nhật sáng khi có sửa, bấm là lưu Obsidian và Google Docs',
    status: 'production',
    changes: {
      improved: [
        'Nút ↻ Cập nhật chuyển ra đầu hàng, bên trái icon Obsidian: ↻ · Obsidian · Docs · Slide · model · nút chính.',
        'Sửa Chuẩn hoá (hoặc Nội dung) trong app thì nút ↻ sáng màu, có chấm báo, cho tới khi Google Docs đã cập nhật.',
        'Bấm ↻: lưu chữ đang sửa vào Obsidian, đọc lại file Obsidian, dựng lại Google Docs bài Chuẩn hoá; xong thì tắt sáng. Docs lỗi thì nút vẫn sáng để bấm lại.',
        'Google Docs tự lưu: nút ↻ đang sáng mà anh ngừng gõ 5 giây thì app tự cập nhật Docs rồi tắt sáng (gõ tiếp thì đếm lại). Lỗi mạng thì nút vẫn sáng, lần gõ sau hoặc bấm ↻ sẽ thử lại.',
      ],
      fixed: [
        'Sửa Chuẩn hoá xong mà chưa đóng hộp Soạn bài thì Google Docs vẫn là bản cũ (Docs chỉ cập nhật lúc đóng hộp). Nay bấm ↻ là cập nhật ngay; đóng hộp vẫn tự cập nhật như trước.',
      ],
    },
  },
  {
    version: '0.7.0',
    date: '2026-12-20',
    title: 'Google Docs bài Chuẩn hoá trình bày giống trong app',
    status: 'production',
    changes: {
      improved: [
        'Google Docs bài Chuẩn hoá trình bày giống khung Chuẩn hoá trong app: font Inter, chương màu nâu, mục bỏ số đầu, gạch đầu dòng lồng đúng cấp, 3 dòng Học phần / Giảng viên / Thời gian soạn chữ nhỏ xám, khoảng cách giữa các phần hợp lý.',
        'Docs của các bài đã có tự dựng lại theo cách mới ở lần app Mac mở bài (mở Soạn bài hoặc danh sách buổi của giảng viên ở Thư viện).',
      ],
    },
  },
  {
    version: '0.6.99',
    date: '2026-12-20',
    title: 'Icon Docs tự mở Google Docs bài Chuẩn hoá',
    status: 'production',
    changes: {
      improved: [
        'Bài nào đã có Chuẩn hoá thì icon Docs (Thư viện và thẻ buổi học Phòng khách) tự trỏ Google Docs chứa nội dung Chuẩn hoá, không phải chèn link tay nữa; link chèn tay cũ được thay. App Mac tự làm khi mở Soạn bài hoặc mở danh sách buổi của giảng viên ở Thư viện.',
        'Tên Google Docs theo quy tắc mới "HK V. Học phần. Tên bài", vd "HK V. Chẩn đoán hình ảnh. Đại cương về Chẩn đoán hình ảnh". Docs cũ tự đổi tên.',
      ],
      fixed: [
        'Giảng viên chưa có link thư mục Drive thì trước đây không tạo được Docs (icon Docs trống mãi). Nay Docs lưu vào thư mục Docs của thư mục Thư viện gốc.',
      ],
    },
  },
  {
    version: '0.6.98',
    date: '2026-12-20',
    title: 'Phòng khách: ngôi sao ngày quan trọng vào hàng icon, icon to hơn',
    status: 'production',
    changes: {
      improved: [
        'Phòng khách: ngôi sao đánh dấu ngày quan trọng chuyển xuống hàng icon (Sao · cách 1 ô · Slide · Photo · Audio · Doc · Anki), icon to hơn 20%.',
      ],
    },
  },
  {
    version: '0.6.97',
    date: '2026-12-20',
    title: 'Phòng khách: bấm trái để mở, bấm phải để sửa từng chi tiết buổi học',
    status: 'production',
    changes: {
      improved: [
        'Thẻ buổi học xếp lại: bên trái Tiết (vd 7 - 10), giờ, Phòng (CS1); bên phải Học phần (số buổi), Hình thức + Tên bài, Giảng viên (số buổi); dưới là 5 icon Slide · Photo · Audio · Doc · Anki của buổi đó.',
        'Bấm chuột trái: học phần, giảng viên, tiết, giờ, phòng mở buổi trong Thư viện; tên bài mở Docs của bài (chưa có Docs thì mở Thư viện); icon mở Slide/Photo/Audio/Doc, Anki vào Phòng học học bộ thẻ.',
        'Bấm chuột phải (điện thoại: nhấn giữ 0,6 giây): sửa ngay chi tiết đó (giờ, phòng, hình thức, học phần, giảng viên trong hộp Sửa buổi học; tên bài trong hộp Tên bài học). Bỏ nút cờ lê.',
      ],
    },
  },
  {
    version: '0.6.96',
    date: '2026-12-20',
    title: 'Soạn bài: Cập nhật tên bài luôn giữ bài đang soạn trong app',
    status: 'production',
    changes: {
      fixed: [
        'Bấm Cập nhật tên bài mà ở tên mới còn một file bài cũ bỏ lại từ trước (vd bản 16/12 hồi bài còn tên): trước đây app báo "không ghi đè" và kẹt. Nay bài đang soạn trong app là bản đúng: app chuyển bài sang tên mới, đè lên file cũ đó (file cũ vào Thùng rác Drive), không hỏi chọn, không tạo bản phụ.',
      ],
    },
  },
  {
    version: '0.6.95',
    date: '2026-12-19',
    title: 'Soạn bài: nút "Có thay đổi" đổi tên thành "Cập nhật"',
    status: 'production',
    changes: {
      changed: [
        'Thư viện và hộp Soạn bài: nút "Có thay đổi" nay là "Cập nhật" (anh chốt: thao tác ở app là chính, Obsidian và Google Docs chỉ là nơi lưu file). Bấm Cập nhật hiện danh sách thay đổi sẽ đẩy lên Obsidian / Google Docs, bấm Cập nhật lần nữa để đẩy.',
      ],
    },
  },
  {
    version: '0.6.94',
    date: '2026-12-19',
    title: 'Bộ câu hỏi: bấm Bỏ / Lưu không còn giật',
    status: 'production',
    changes: {
      fixed: [
        'Bộ câu hỏi: bộ nhiều câu (~170) bấm Bỏ hay Lưu một câu bị giật, chờ lâu. Nguyên nhân: mỗi lần bấm app vẽ lại cả bộ và chỉnh cao từng ô một (~1.000 ô, mỗi ô bắt trình duyệt dàn trang lại). Nay Bỏ/Lưu chỉ gỡ đúng thẻ đó (~30 ms), vẽ lại cả bộ cũng nhanh (~140 ms với ~320 câu).',
        'Giải thích của câu hỏi (nguyên phần ###) không còn chép dòng ghi chú của Claude như "(Cần kiểm tra: …)", "(Bổ sung: …)"; các dòng này cũng không đưa vào tạo câu hỏi.',
      ],
    },
  },
  {
    version: '0.6.93',
    date: '2026-12-19',
    title: 'Soạn bài: nhập hoặc đổi tên bài không còn mất bài đã soạn',
    status: 'production',
    changes: {
      fixed: [
        'Soạn bài: thư mục và file "<bài>.md" trong Obsidian đặt theo tên bài, nên khi anh nhập tên bài (lúc trước để trống) hoặc đổi tên, mở lại Soạn bài thấy trống. Nay chưa cập nhật thì Soạn bài vẫn mở bài theo tên cũ; Cập nhật thì chuyển file sang tên mới, giữ bộ câu hỏi đang soạn và đúng Google Docs cũ (đổi tên Docs). Chỗ tên mới đã có bài soạn khác thì không ghi đè, báo anh.',
        'Soạn bài: tên bài (tên, số buổi, loại tiết) đổi mà bài soạn còn theo tên cũ thì hiện nút "Có thay đổi" cạnh nút Soạn ở Thư viện và trong hộp Soạn bài. Bấm vào xem từng thay đổi (file Obsidian, thư mục các bước, tên Google Docs, bộ câu hỏi đang soạn), bấm Cập nhật thì app mới đổi; Để sau thì giữ nguyên, Soạn bài vẫn mở bài theo tên cũ.',
      ],
    },
  },
  {
    version: '0.6.92',
    date: '2026-12-19',
    title: 'Soạn bài: Bộ câu hỏi tạo theo chương → phần, giải thích là đúng phần đó, khung trái như Chuẩn hoá',
    status: 'production',
    changes: {
      improved: [
        'Tạo câu hỏi cả bài: lần lượt từng chương (##), trong chương chia theo phần (###) từ trên xuống. Claude chỉ ghi câu thuộc phần nào (vài chữ); app chép nguyên phần đó làm Giải thích (không tốn token, chỉ một phần, không cả chương). Câu xếp theo thứ tự trong bài.',
        'Bộ câu hỏi: khung trái hiện bài Chuẩn hoá đúng như ở bước Chuẩn hoá (bảng, tiêu đề, danh sách), ghi rõ "Nguồn: Chuẩn hoá · tên file"; vẫn bôi đen một đoạn để tạo câu hỏi riêng. Sửa bài ở bước Chuẩn hoá.',
        'Bấm vào một câu: khung trái cuộn tới và tô phần nguồn của câu đó. Đang tạo chương nào thì tiêu đề chương đó nằm đầu khung trái.',
        'Sang bước Bộ câu hỏi thì tự đọc lại file Chuẩn hoá (vừa sửa trong Obsidian cũng thấy ngay).',
      ],
    },
  },
  {
    version: '0.6.91',
    date: '2026-12-18',
    title: 'Soạn bài: bỏ giải thích tự tạo, ghi chú Chuẩn hoá chữ đỏ, nút theo bước, công thức trong Bộ câu hỏi',
    status: 'production',
    changes: {
      improved: [
        'Bộ câu hỏi: Claude không tạo phần Giải thích nữa (trước đây app chép cả mục, có khi cả chương), chỉ ghi Nhãn mức câu hỏi; ô Giải thích để trống, anh cần thì tự thêm. Áp dụng cả khi anh tự sửa Prompt. Thẻ cũ giữ nguyên.',
        'Chuẩn hoá: dòng ghi chú của Claude để anh kiểm tra (Cần kiểm tra, Bổ sung, Ghi chú…) là một dòng riêng, cả dòng chữ đỏ (thấy trong Obsidian, khung xem/sửa của app và Google Docs). Anh kiểm, sửa xong thì xoá dòng đó. Nội dung bài vẫn viết bình thường. Bộ câu hỏi bỏ qua hẳn các dòng ghi chú đỏ.',
        'Nút chính theo bước: ở Nội dung là "Chuẩn hoá", ở Chuẩn hoá là "Tạo câu hỏi" (tạo câu hỏi cho cả bài như nút Tạo câu hỏi bên Bộ câu hỏi).',
        'Bộ câu hỏi: câu hỏi, lựa chọn, giải thích có công thức $…$ hiện thành công thức như Phòng học; bấm vào thì hiện chữ để sửa, rời ô thì vẽ lại.',
      ],
    },
  },
  {
    version: '0.6.90',
    date: '2026-12-18',
    title: 'Soạn bài: sửa Nội dung thì chuẩn hoá lại; Xoá toàn bộ bài học xoá cả file Soạn bài',
    status: 'production',
    changes: {
      fixed: [
        'Soạn bài: file Chuẩn hoá chỉ còn "# " và dòng trống (sau khi xoá hết chữ) bị coi là đã chuẩn hoá nên bấm Soạn bài không chạy lại. Nay file rỗng như vậy tính là chưa có, Soạn bài chuẩn hoá luôn.',
      ],
      improved: [
        'Soạn bài: sửa Nội dung sau lần Chuẩn hoá gần nhất thì bước Chuẩn hoá hiện "Cần chạy lại"; bấm Soạn bài sẽ hỏi rồi chuẩn hoá lại (ghi đè file Chuẩn hoá). Bài chuẩn hoá trước bản này chưa có dấu nên chỉ nhận ra từ lần chuẩn hoá sau.',
        'Thư viện – nút "Xoá toàn bộ nội dung bài học" (trong app): xoá hết, kể cả mọi file Soạn bài của bài trong Obsidian (Nội dung, Chuẩn hoá, Bộ câu hỏi…) và Google Docs của bài — vào Thùng rác Drive, 30 ngày còn lấy lại được. Mở lại Soạn bài là bài trắng.',
      ],
    },
  },
  {
    version: '0.6.89',
    date: '2026-12-18',
    title: 'Soạn bài: xoá bảng không còn hiện lại',
    status: 'production',
    changes: {
      fixed: [
        'Soạn bài – khung Nội dung và Chuẩn hoá: bôi đen xoá cả bảng (hoặc vài hàng của bảng, công thức $$, đường kẻ ngang) thì xoá luôn trong file; trước đây bấm Enter hay vẽ lại là bảng hiện lại. ⌘Z vẫn lấy lại được.',
      ],
    },
  },
  {
    version: '0.6.88',
    date: '2026-12-18',
    title: 'Soạn bài: Enter trong danh sách giống Google Docs',
    status: 'production',
    changes: {
      fixed: [
        'Soạn bài – Enter ở dòng gạch đầu/đánh số có dòng con: trước đây phần chữ sau dấu nháy bị đẩy thành dòng con (thụt 2 cấp). Nay mở dòng mới CÙNG CẤP ngay dưới, các dòng con nằm dưới dòng mới; dòng số tự tăng số.',
        'Soạn bài – Enter ở dòng gạch đầu rỗng: lùi ra một cấp (như Shift+Tab); ở cấp ngoài cùng thì thành đoạn thường. Mỗi lần Enter hoàn tác được bằng ⌘Z.',
      ],
    },
  },
  {
    version: '0.6.87',
    date: '2026-12-18',
    title: 'Soạn bài: ⌘Z hoàn tác, sửa thanh định dạng đổi nhầm dòng',
    status: 'production',
    changes: {
      added: [
        'Soạn bài – thanh định dạng: H1 = chương (I, II, III), H2 = mục (A, B, C), H3 = phần (1, 2, 3); tên bài đã có sẵn nên không cần nút.',
        'Soạn bài – khung Nội dung và Chuẩn hoá: ⌘Z hoàn tác, ⇧⌘Z (hoặc ⌘Y) làm lại; mỗi bước là một lần bấm nút, Tab, Enter hoặc một đợt gõ chữ (tối đa 100 bước). Hoàn tác xong tự lưu Obsidian.',
      ],
      fixed: [
        'Soạn bài – thanh định dạng: bài có dòng trống thì các nút H1/H2/H3, chấm tròn, Tab đổi nhầm sang dòng khác (thường là dòng trống phía trên). Nay đổi đúng dòng đang đứng, dấu nháy giữ đúng chỗ.',
        'Soạn bài – in đậm/nghiêng khi bôi đen qua nhiều dòng; dòng đánh số thành tiêu đề vẫn giữ số; Tab/chấm tròn dùng đúng kiểu gạch đầu (* hoặc -) và thụt lề của file; danh sách có dòng trống xen giữa vẫn hiện lồng cấp đúng.',
      ],
    },
  },
  {
    version: '0.6.86',
    date: '2026-12-18',
    title: 'Soạn bài: thanh định dạng dưới khung bài soạn',
    status: 'production',
    changes: {
      added: [
        'Soạn bài – bước Nội dung và Chuẩn hoá: thanh định dạng nằm dưới khung bài soạn, gồm In đậm, In nghiêng, Tiêu đề 1/2/3, Chấm tròn, Thụt vào, Lùi ra. Nút sáng theo chỗ đang đứng; phím tắt ⌘B, ⌘I, Tab, Shift+Tab. Đổi xong tự lưu Obsidian.',
      ],
      improved: [
        'Soạn bài – khi Claude đang chạy một bước (vd Chuẩn hoá), anh vẫn sửa được Nội dung; chỉ khoá đúng bước Claude đang ghi. Đang gõ mà hộp báo tiến độ thì dấu nháy vẫn giữ nguyên chỗ.',
      ],
    },
  },
  {
    version: '0.6.85',
    date: '2026-12-17',
    title: 'Soạn bài: sửa thẳng trên khung xem như Google Docs',
    status: 'production',
    changes: {
      improved: [
        'Soạn bài – bước Nội dung và Chuẩn hoá: bấm một lần vào đâu cũng có dấu nháy, sửa liền mạch qua nhiều dòng như Google Docs, không mở từng dòng, không chuyển sang màn hình chữ md. Enter tách dòng (gạch đầu dòng mới cùng cấp), ngừng gõ 1 giây là tự lưu Obsidian; công thức, link, ghi chú Slide và số mục giữ nguyên trong file.',
      ],
    },
  },
  {
    version: '0.6.84',
    date: '2026-12-17',
    title: 'Sửa lỗi quyền khi bấm Cập nhật sự kiện ĐRL',
    status: 'production',
    changes: {
      fixed: [
        'Sự kiện – sửa lỗi "Missing or insufficient permissions" khi bấm Cập nhật (luật đọc kho bài đã quét).',
      ],
    },
  },
  {
    version: '0.6.83',
    date: '2026-12-17',
    title: 'Nút bài học chưa có nội dung không sáng nữa',
    status: 'production',
    changes: {
      fixed: [
        'Thư viện – nút Soạn, Obsidian chỉ sáng khi bài đã soạn (có Google Docs của bài); nút Audio chỉ sáng khi đã có file ghi âm. Chưa có thì hiện viền đứt như các nút trống khác (vẫn bấm được để soạn / ghi âm).',
      ],
    },
  },
  {
    version: '0.6.82',
    date: '2026-12-17',
    title: 'Xoá trắng nội dung một buổi học',
    status: 'production',
    changes: {
      added: [
        'Thư viện (Admin) – bấm đôi vào tên bài thì dưới ô tên hiện nút "Xoá toàn bộ nội dung bài học này" (buổi nhiều bài: "…buổi này (N bài)"). Bấm lần nữa trong 4 giây để xác nhận: buổi trở về trắng, bỏ tên bài, link Slide/Photo/Audio/Doc, bộ thẻ thành trống (bản cũ vẫn ở lịch sử bộ thẻ). File Soạn bài trong Obsidian giữ nguyên.',
      ],
    },
  },
  {
    version: '0.6.81',
    date: '2026-12-17',
    title: 'Nút bài học: chuột trái mở, chuột phải sửa',
    status: 'production',
    changes: {
      improved: [
        'Thư viện – Admin bấm chuột phải (điện thoại: nhấn giữ) vào bất kỳ nút nào của bài học là vào sửa; chuột trái vẫn là mở. Slide/Photo/Audio/Doc (kể cả nút còn trống): hộp sửa / xoá link. Anki: trình soạn bộ thẻ.',
        'Thư viện – chuột phải vào nút Soạn (hoặc Obsidian): soạn lại bài theo slide mới. File Nội dung và Chuẩn hoá cũ được cất vào thư mục "Bản cũ" (không xoá), hộp Soạn bài quay về bước 1 để Nhập nội dung slide mới. Thẻ đã lưu trong Phòng học giữ nguyên.',
      ],
    },
  },
  {
    version: '0.6.80',
    date: '2026-12-16',
    title: 'Kéo bài: xếp trên màn hình, bấm Lưu mới ghi',
    status: 'production',
    changes: {
      improved: [
        'Thư viện – kéo bài sang buổi khác (Admin) giờ chỉ xếp lại trên màn hình, kéo bao nhiêu lần cũng được (cả đổi chỗ trong cùng buổi). Thanh dưới màn hình báo "Đã kéo N lần · chưa lưu" với nút Lưu / Huỷ.',
        'Thư viện – bấm Lưu: đọc thứ tự mới rồi dời tên bài, link Slide/Photo/Audio/Doc và bộ thẻ (kèm tiến độ học, thẻ tự sửa/ẩn của mọi người) một lượt, rồi đăng luôn.',
        'Thư viện – bài đã kéo tô nền nhạt, buổi có thay đổi viền vàng nét đứt.',
      ],
      fixed: [
        'Thư viện – dời bộ thẻ gộp một lượt, đọc danh sách người học một lần và xử lý song song (trước đây tuần tự từng người × từng bài nên rất chậm).',
        'Thư viện – đang giữ/kéo bài thì không vẽ lại danh sách buổi (trước đây dữ liệu mới về giữa chừng làm hỏng lượt kéo).',
        'Thư viện – giữ chuột không còn bôi đen chữ; tay rung nhẹ (dưới 12px) trong 2 giây giữ không còn huỷ lượt kéo.',
      ],
    },
  },
  {
    version: '0.6.79',
    date: '2026-12-16',
    title: 'Cập nhật sự kiện ĐRL: so giờ quét, lưu mọi bài, so trùng tiêu đề + nội dung',
    status: 'production',
    changes: {
      improved: [
        'Sự kiện – nút Cập nhật (app Mac): đọc giờ quét ghi trong file drl-….json; file cũ hơn 1 tiếng (hoặc chưa có) thì mở Cốc Cốc quét lại, dưới 1 tiếng thì dùng luôn file đó.',
        'Sự kiện – lưu mọi bài trong file (cả bài không có key ĐRL) để lần sau so trùng; bài Haiku đã loại cũng được nhớ, không gửi Haiku đọc lại.',
        'Sự kiện – so trùng không dựa vào link: so tiêu đề (dòng đầu bài) rồi so nội dung, giống từ 80% là bài đã có và bỏ qua. Haiku chỉ đọc bài có key ĐRL còn lại.',
        'Sự kiện – sau Haiku gộp lần cuối với sự kiện đã có (cùng ngày, điểm, tiêu chí, tên gần giống). Báo cáo ghi đủ: bài trong file, đã có, mới, không key, gửi Haiku, thêm, cần điền, loại, gộp.',
      ],
      added: [
        'Sự kiện – bài nhắc lại có đổi ngày hoặc số điểm được tạo thành sự kiện mới, gắn tag "Cập nhật" (xanh dương) dưới tên sự kiện.',
        'Tiện ích MyHome 1.3.1 – đầu file drl-….json có "Thời gian quét": Bắt đầu và Xong (giờ Việt Nam, tính chung cả lần quét, Quét lại thì cập nhật giờ Xong); tên file theo giờ Xong. App so giờ Xong với giờ máy.',
        'Tiện ích MyHome 1.3.1 – mở trang quét khi lần quét gần nhất đã quá 1 tiếng: báo gọn Lần quét gần nhất (giờ:phút Thứ, ngày-tháng-năm) · Thời gian quét · Số CLB đã quét · Số bài đã quét · Số bài có ĐRL.',
      ],
    },
  },
  {
    version: '0.6.78',
    date: '2026-12-16',
    title: 'Prompt tạo câu hỏi v2.1',
    status: 'production',
    changes: {
      improved: [
        'Bộ câu hỏi – prompt tạo câu hỏi mặc định nâng lên v2.1: thêm các dạng câu về chuỗi trình tự (sắp xếp trình tự, mắt xích liền kề, mũi tên chuyển pha, bắt lỗi bước sai, đứt gãy chuỗi), nguyên tắc nền (chỉ kiến thức trong bài, đúng 1 đáp án, bỏ phương án Tất cả/Không có), cách xử lý bảng và câu lâm sàng.',
      ],
    },
  },
  {
    version: '0.6.77',
    date: '2026-12-16',
    title: 'Soạn bài bỏ bước Tổng quan, nút Tạo câu hỏi cả bài',
    status: 'production',
    changes: {
      added: [
        'Soạn bài – bước Bộ câu hỏi có nút "Tạo câu hỏi" ở khung bên trái: Claude soạn câu trắc nghiệm cho cả bài Chuẩn hoá, lần lượt từng mục chính (xong mục nào hiện mục đó), bỏ phần giới thiệu đầu bài, mục Ôn luyện và nguồn / tài liệu tham khảo ở cuối.',
      ],
      improved: [
        'Soạn bài – bài Chuẩn hoá giờ là file "<tên bài>.md" thấy được trong Obsidian và là Google Docs của bài (giữ đúng Docs đã có, công thức vẫn hiện đúng); bấm đôi vào chữ ở bước Chuẩn hoá để sửa thẳng trong app. Icon Obsidian ở Thư viện mở bài Chuẩn hoá.',
        'Soạn bài – bài soạn trước đây: khi mở lại, file Tổng quan cũ đổi tên thành "<tên bài> (Tổng quan cũ).md" (không xoá, anh tự xoá nếu không cần), bài Chuẩn hoá ra thay chỗ.',
      ],
      removed: [
        'Soạn bài – bỏ hẳn bước Tổng quan: còn 3 bước Nội dung → Chuẩn hoá → Bộ câu hỏi, nút Soạn bài chạy tới Chuẩn hoá (kèm nạp bộ Ôn luyện). Bộ câu hỏi chỉ tạo từ bài Chuẩn hoá.',
      ],
    },
  },
  {
    version: '0.6.76',
    date: '2026-12-16',
    title: 'Tag bộ thẻ, Phòng khách gọn hơn',
    status: 'production',
    changes: {
      added: [
        'Phòng học – tag cho bộ thẻ: Lượng giá, Củng cố, Trọng tâm, Thử sức, Tham khảo (mỗi tag một màu, rê chuột xem chú thích). Tag hiện thành ô nhỏ bên phải tên bài ở cây Bộ thẻ và cạnh nút "← Bộ thẻ" khi học.',
        'Phòng học – Admin, Mod gán tag ở menu bánh răng của dòng bài (Mod chỉ đổi được tag). Bộ cũ để trống tag.',
        'Soạn bài – hàng chọn tag cho bộ thẻ sẽ nạp: bước Chuẩn hoá cho bộ "<tên bài>. Ôn luyện" (gợi ý Lượng giá), bước Bộ câu hỏi cho bộ thẻ của bài (gợi ý Củng cố). Bộ đã có tag thì hiện sẵn tag đó; nạp xong hoặc bấm đổi là lưu tag.'
      ],
      improved: [
        'Phòng học – bài có nhiều bộ thẻ (bộ chính + bộ Ôn luyện) gộp thành một dòng: bấm tên bài học tất cả, bấm ô tag chỉ học bộ có tag đó; số Mới/Đang học/Đến hạn là tổng các bộ.'
      ],
      removed: [
        'Bỏ khung ảnh chào mừng ở Phòng khách (ảnh nền, dòng ngày, lời chào, câu trích dẫn).'
      ]
    }
  },
  {
    version: '0.6.75',
    date: '2026-12-16',
    title: 'Soạn bài: Chuẩn hoá bám bài giảng, Tổng quan, bộ Ôn luyện',
    status: 'production',
    changes: {
      added: [
        'Soạn bài – bước 3 đổi tên thành Tổng quan: file Obsidian và Google Docs có phần Tổng quan ở trên (nội dung chính của bài → nội dung chính từng đề mục → câu hỏi gợi nhớ dạng thẻ lật) và Dàn ý ngắn gọn ở dưới.',
        'Soạn bài – câu trắc nghiệm, Đúng/Sai, câu ôn tập của giảng viên được gom vào mục Ôn luyện cuối file Chuẩn hoá và nạp luôn thành bộ thẻ riêng "<tên bài>. Ôn luyện" (nháp, xem ở Phòng học). Câu giảng viên không cho đáp án thì em tự chọn và đánh dấu ".." ở cuối đáp án.',
        'Thẻ trắc nghiệm Đúng/Sai chỉ có 2 lựa chọn.',
        'Soạn bài – bấm Soạn bài khi chưa có nội dung thì mở luôn hộp Nhập file md.'
      ],
      improved: [
        'Soạn bài – Chuẩn hoá giữ đúng khung I, II, III… và đủ số ý của bài giảng, chỉ làm gọn, sửa sai, bổ sung chỗ thiếu.',
        'Soạn bài – mỗi bước một skill riêng trong kho Obsidian (_Skill/chuan-hoa, _Skill/tong-quan), mỗi bước chỉ gửi đúng đầu vào của nó nên nhanh và đỡ tốn hơn.',
        'Soạn bài – công thức ($…$) hiện đúng trên Google Docs (mũi tên, độ, số mũ…).'
      ],
      removed: [
        'Soạn bài – bỏ theo dõi số slide, bỏ lọc chú thích tiếng Anh ở bước Nội dung (md anh đã đọc, sửa được giữ nguyên), bỏ khung Cần lưu tâm.'
      ]
    }
  },
  {
    version: '0.6.74',
    date: '2026-12-15',
    title: 'Điểm rèn luyện nhập từ phiếu của trường',
    status: 'production',
    changes: {
      improved: [
        'Điểm rèn luyện – sự kiện nhập từ phiếu ĐRL của trường (mã hoạt động như HDHT252620260610-132) được tính riêng từng mã: hai hoạt động trùng tên cùng ngày (vd 2 lần "Tình huống tài chính") không còn bị gộp thành một, và luôn nằm đúng học kì ghi trên phiếu (vd HKIII 2025-2026) kể cả hoạt động có mã tháng 8.',
        'Điểm rèn luyện – nhận cả mã hoạt động kiểu mới không ghi ngày trên phiếu HK1 2026-2027 (vd HDHT26271HSC003), mỗi mã vẫn là một hoạt động riêng.',
        'Điểm rèn luyện – các học kì xếp theo thứ tự học kì (học kì hiện tại trên cùng, rồi mới tới cũ), nên khối HKI 2026-2027 nhập từ phiếu không còn bị đẩy xuống dưới HKIII 2025-2026.',
        'Điểm rèn luyện – điểm tổng học kì cũng hiện phần dư (vd 165/100) khi tổng đã đạt 100. Chưa đủ 100 thì vẫn tính như cũ: điểm dư của một tiêu chí không bù cho tiêu chí khác (vd Tiêu chí 1 được 76 mà các tiêu chí khác 0 thì tổng vẫn 40). Xếp loại vẫn theo điểm tối đa 100.'
      ]
    }
  },
  {
    version: '0.6.73',
    date: '2026-12-15',
    title: 'Điểm rèn luyện hiện điểm vượt trần',
    status: 'production',
    changes: {
      improved: [
        'Phòng khách › Sự kiện › Điểm rèn luyện – điểm từng tiêu chí (và từng mục con) không còn dừng ở mức trần: tham gia dư sự kiện thì hiện đúng số đang có, vd Tiêu chí 3 45/20, để biết mình đã dư bao nhiêu phòng khi có sự kiện bị tính thiếu. Tổng điểm và xếp loại vẫn tính theo trần của từng tiêu chí (tối đa 100) như quy định HIU.'
      ]
    }
  },
  {
    version: '0.6.72',
    date: '2026-12-15',
    title: 'Điểm rèn luyện mở cho User',
    status: 'production',
    changes: {
      improved: [
        'Phòng khách › Sự kiện – tài khoản User dùng đủ phần Điểm rèn luyện như Member: tick Đã đăng kí / Đã tham gia / Sự kiện trùng / Ẩn sự kiện và tự nhập điểm mục "Khác" đều được lưu vào dữ liệu riêng của từng người. Khách (chưa đăng nhập) vẫn chỉ tính thử trên màn hình.'
      ]
    }
  },
  {
    version: '0.6.71',
    date: '2026-12-14',
    title: 'Phòng học: Ẩn, Xoá thẻ và bóng đèn',
    status: 'production',
    changes: {
      added: [
        'Phòng học – màn học thẻ có nút Ẩn (giữa "← Bộ thẻ" và bộ đếm): thẻ biến mất khỏi bộ thẻ của riêng anh, người khác vẫn học bình thường. Muốn hiện lại: Cài đặt bộ thẻ › Hiện lại thẻ đã ẩn.',
        'Phòng học – nút Xoá (giữa bộ đếm và Sửa thẻ). Member: thẻ biến mất khỏi bộ thẻ của mình và gửi yêu cầu cho Admin, Mod; đồng ý thì thẻ ẩn khỏi bộ thẻ chung, từ chối thì chỉ người yêu cầu không thấy thẻ đó. Admin, Mod bấm Xoá thì thẻ ẩn thẳng khỏi bộ thẻ chung (hiện lại được trong trình soạn thẻ). Không hỏi lại bằng hộp thoại, chỉ báo một dòng nhỏ dưới cùng.',
        'Phòng học – bóng đèn ở góc dưới bên phải, ngang đồng hồ: rê chuột thì bóng ửng ấm và hiện các nút đang ẩn + bảng phím tắt; bấm thì bóng sáng hẳn (bóng vàng, dây tóc đỏ, tia sáng toả ra), bấm lần nữa để tắt (máy nhớ lựa chọn).'
      ],
      improved: [
        'Phòng học – nút Ẩn, Xoá, Sửa thẻ, dãy Copy/Dịch/Hướng dẫn/Đọc và dãy logo AI mặc định ẩn cho màn học gọn; rê chuột vào chỗ nút thì hiện. Mọi nút ẩn đều bấm 2 lần mới chạy (lần 1 hiện nút và viền cam "Bấm lần nữa để xác nhận", lần 2 mới làm) để tránh bấm nhầm, cả trên máy tính lẫn điện thoại.'
      ]
    }
  },
  {
    version: '0.6.70',
    date: '2026-12-13',
    title: 'Thư viện: sửa nhanh link từng bài học',
    status: 'production',
    changes: {
      improved: [
        'Thư viện (Admin) – bấm chuột phải (điện thoại: nhấn giữ) vào icon Slide/Photo/Audio/Doc của một bài là mở ngay hộp sửa link Drive của icon đó, không cần bấm đôi tên bài trước.'
      ]
    }
  },
  {
    version: '0.6.69',
    date: '2026-12-13',
    title: 'Thư viện: số buổi, số tiết và kéo bài sang buổi khác',
    status: 'production',
    changes: {
      added: [
        'Thư viện – dưới email giảng viên có dòng "7 Buổi - 30 Tiết - 1:4 - 2:4 …" lấy theo thời khoá biểu: số buổi màu xanh, số tiết màu cam, buổi đã học xong mờ đi (không tính buổi Thi, buổi Tạm ngưng).',
        'Thư viện (Admin) – bấm giữ 2 giây vào một bài (tên bài + dãy nút) rồi kéo sang buổi khác. Link Slide/Photo/Audio/Doc và bộ thẻ Anki (kèm tiến độ học) đi theo bài, lưu xong đăng luôn.'
      ],
      improved: [
        'Thư viện – khung buổi học ghi Buổi + số tiết, Thứ + ngày, giờ học, tag trên 4 dòng.',
        'Thư viện – kéo bài: có vạch xanh chỉ chỗ bài sẽ chèn, thả đâu nằm đúng chỗ đó.'
      ]
    }
  },
  {
    version: '0.6.68',
    date: '2026-12-12',
    title: 'Phòng học: sửa cây Bộ thẻ và công thức',
    status: 'production',
    changes: {
      improved: [
        'Bộ thẻ – dải màu Quan trọng chỉ ôm tên bài và ngôi sao, đậm ở giữa, nhạt dần về cả hai bên.'
      ],
      fixed: [
        'Bộ thẻ – bánh răng (Admin) hiện ngay trước nút +/− của đúng dòng, không dồn về mép trái.',
        'Bộ thẻ – tài liệu thêm của giảng viên (vd Tài liệu chuẩn đoán hình ảnh 2026) hiện đúng học phần và đúng tên như Thư viện, không còn hiện mã "…-gv-custom-…" ở cuối cây.',
        'Thẻ học – công thức LaTeX $…$ trong câu hỏi, lựa chọn, đáp án và giải thích được vẽ bằng KaTeX như Soạn bài, không còn hiện mã thô.'
      ]
    }
  },
  {
    version: '0.6.67',
    date: '2026-12-12',
    title: 'Sách dịch: phím tắt',
    status: 'production',
    changes: {
      added: [
        'Sách dịch – phím Esc: đang đọc thì về trang đầu chương; bấm tiếp thì lùi ra danh sách chương, rồi kệ sách, tủ sách, cuối cùng đóng.',
        'Sách dịch – Lật trang: phím ↑ mở hết băng che chú thích, bấm lần nữa che lại hết; phím ↓ mở lần lượt từng chú thích 1 → 2 → 3… Lật sang trang mới thì băng che tự che lại để học tiếp.'
      ]
    }
  },
  {
    version: '0.6.66',
    date: '2026-12-12',
    title: 'Sách dịch trong Thư viện',
    status: 'production',
    changes: {
      added: [
        'Thư viện có thêm ô "Sách dịch" cạnh "Tài liệu": Kệ sách (vd Giải phẫu, Sinh lý) → Sách → Chương. Mỗi chương là một file sách dịch HTML, giữ nguyên chất lượng hình.',
        'Hai chế độ đọc: Cuộn dọc (mặc định) và Lật trang. Lật trang mỗi lượt hiện 2 trang: mặt hình và mặt chú thích, máy tính xếp cạnh nhau, trang nào cũng cùng khổ A4 như PDF (trang nhiều chữ thì chữ nhỏ lại cho vừa khung) và thu cho thấy trọn cả 2 trang, điện thoại xếp trên dưới; lật bằng nút mũi tên, phím ← →, hoặc vuốt trên điện thoại.',
        'Lật trang che tên các chú thích bằng băng màu: rê chuột (máy tính) hoặc chạm (điện thoại) để hiện, vừa đọc vừa học.',
        'Quyền đọc: Khách đọc chương 1, User đọc 2 chương đầu, Member đọc cả cuốn. Chương bị khoá hiện ổ khoá, Firebase chặn thật cả file.',
        'Bấm tên chương trên đường dẫn (vd Đầu và Cổ) là về trang đầu của chương.',
        'Trang Mục lục của chương: bấm vào tên thẻ (vd 1-1 Hộp sọ: Nhìn từ trước) là tới ngay thẻ đó, ở cả Cuộn dọc và Lật trang.',
        'Admin thêm/đổi tên/xoá kệ, sách, chương; thêm nhiều file chương một lúc, thay file, đổi thứ tự chương ngay trong trang Sách dịch.'
      ]
    }
  },
  {
    version: '0.6.65',
    date: '2026-12-12',
    title: 'Rê chuột: khung phóng 2%, chữ phóng 6%',
    status: 'production',
    changes: {
      improved: [
        'Toàn web: rê chuột lên nút, tab, thẻ, ô chọn thì khung chỉ phóng nhẹ 2%, chữ và icon bên trong phóng 6%, không còn cả khung to vọt ra. Hàng tiêu chí Điểm rèn luyện và hàng bộ thẻ Phòng học: hàng đứng yên, chữ phóng 6%. Icon lửa, quà, sao, bánh răng… cũng phóng 6% cho đồng bộ.'
      ],
      fixed: [
        'Phòng học, Phòng tập (học và Đấu trường): rê chuột lên ô lựa chọn trắc nghiệm, khung ô chỉ phóng nhẹ 2%, chữ bên trong phóng 6%, không còn tràn ra ngoài lề thẻ.',
        'Sửa thẻ và Soạn bài – Bộ câu hỏi: hàng nhập lựa chọn chỉ phóng nhẹ 2% khi rê chuột.'
      ]
    }
  },
  {
    version: '0.6.64',
    date: '2026-12-12',
    title: 'Obsidian và Docs chỉ còn Dàn ý',
    status: 'production',
    changes: {
      improved: [
        'Obsidian chỉ để đọc Dàn ý: mỗi bài là một file mang tên bài ngay trong thư mục tài liệu, vd …/Tài liệu chuẩn đoán hình ảnh 2026/B1 1. Đại cương.md. Nội dung, Chuẩn hoá, Bộ câu hỏi nằm trong thư mục ẩn .soan-bai (Soạn bài vẫn dùng đủ 4 bước).',
        'Google Docs chỉ tạo cho Dàn ý, tên có đủ đường đi, vd "Học kì V - Chẩn đoán hình ảnh - Tài liệu chuẩn đoán hình ảnh 2026 - B1 1. Đại cương". Không tạo Docs cho Nội dung, Chuẩn hoá, Bộ câu hỏi nữa.',
        'Dàn ý không còn link sang Chuẩn hoá. Icon Obsidian ở Thư viện mở thẳng Dàn ý; không tạo ghi chú buổi trong thư mục Docs nữa.',
        'Bài cũ tự chuyển sang cách lưu mới khi mở lại Soạn bài; thư mục cũ trống tự xoá.'
      ]
    }
  },
  {
    version: '0.6.63',
    date: '2026-12-12',
    title: 'Tên bản theo ngày.tháng.năm',
    status: 'production',
    changes: {
      improved: [
        'Tài khoản – Thông tin: tên bản đổi sang dạng ngày.tháng.năm.lượt phát hành trong ngày (ví dụ 12.12.26.v03). Mỗi lần phát hành, GitHub cũng gắn nhãn đúng tên này để dễ tìm lại bản cũ.'
      ]
    }
  },
  {
    version: '0.6.62',
    date: '2026-12-12',
    title: 'Soạn bài: tiêu đề rõ ràng, sửa Dàn ý trong app, chỗ lưu mới',
    status: 'production',
    changes: {
      improved: [
        'Khung xem Nội dung, Chuẩn hoá, Dàn ý: cấp càng cao chữ càng to và đậm. Tên bài 20px đậm có gạch dưới, mục I, II 17px đậm màu nâu đất, mục A, B / 1, 2 15px nửa đậm, mục a, b 14px xám đậm; cả khung dùng font Inter.',
        'Dòng Học phần, Giảng viên, Thời gian soạn ở đầu bài hiện chữ nhỏ màu xám, không thành gạch đầu dòng.',
        'Khung xem bỏ chữ/số đầu mục con (A. Định nghĩa → Định nghĩa, 1. Khái niệm → Khái niệm); mục lớn I, II giữ nguyên. File Obsidian không đổi.',
        'Dàn ý mới: mục trong chủ đề chỉ ghi chữ (Định nghĩa, Phân loại…), gạch đầu dòng tối đa 2 tầng; skill đã sửa và app tự chỉnh nếu Claude viết sai.',
        'Obsidian: bài soạn lưu ngay dưới thư mục tài liệu/giảng viên, vd …/Chẩn đoán hình ảnh/Tài liệu chuẩn đoán hình ảnh 2026/B1 1. Đại cương (không qua Docs/Buổi N). Bài cũ tự chuyển sang khi mở lại Soạn bài, link trong file sửa theo.',
        'Google Docs: tên file có đủ đường đi, vd "Học kì V - Chẩn đoán hình ảnh - Tài liệu chuẩn đoán hình ảnh 2026 - B1 1. Đại cương - 3. Dàn ý". Docs cũ tự đổi tên khi mở lại Soạn bài, không tạo bản trùng.'
      ],
      added: [
        'Soạn bài, bước Dàn ý: bấm đôi vào chữ để thêm/sửa ngay trong app (mở đúng dòng vừa bấm). Ngừng gõ 1 giây là tự lưu vào Obsidian; bấm Esc (hoặc chuyển bước, đóng hộp) để xong, app cập nhật luôn Google Docs.'
      ]
    }
  },
  {
    version: '0.6.61',
    date: '2026-12-12',
    title: 'Soạn bài: hiện công thức và định dạng md đầy đủ',
    status: 'production',
    changes: {
      improved: [
        'Soạn bài: công thức viết dạng $…$ hoặc $$…$$ (vd $3 \\times 10^{16}$ Hz) hiện thành công thức đẹp thay vì chữ thô. Bên nguồn của Bộ câu hỏi còn hiện chữ đậm; sửa chữ quanh công thức vẫn ghi đúng vào file Obsidian.',
        'Bước Nội dung, Chuẩn hoá, Dàn ý: khung xem hiện tiêu đề, chữ đậm/nghiêng, danh sách lồng thụt lề, bảng có khung, (Slide N) chữ nhỏ, thay cho chữ md thô.',
        'Skill chuẩn hoá thêm quy tắc giữ công thức, số mũ, ký hiệu khoa học ở dạng $…$ cho đúng như bản gốc.'
      ]
    }
  },
  {
    version: '0.6.60',
    date: '2026-12-11',
    title: 'Soạn bài: Nhập, Dán nội dung; bỏ DataLab',
    status: 'production',
    changes: {
      added: [
        'Soạn bài, bước Nội dung: nút "Nhập" mở thư mục Tải về để chọn file .md hoặc .txt, nút "Dán" lấy chữ anh đang copy. App tự chèn tiêu đề bài, ghi vào file "1. Nội dung" và hỏi trước khi ghi đè.'
      ],
      removed: [
        'Bỏ DataLab: không còn mục "Key DataLab" trong menu Tài khoản, nút "Soạn bài" không tự đọc file Slide nữa. Chưa có nội dung thì app nhắc bấm Nhập hoặc Dán, có rồi thì chạy tiếp Chuẩn hoá và Dàn ý.'
      ]
    }
  },
  {
    version: '0.6.59',
    date: '2026-12-11',
    title: 'Thư viện: thẻ Tài liệu ghi Buổi 1, Buổi 2',
    status: 'production',
    changes: {
      improved: [
        'Thư viện, thẻ "Tài liệu:": các mục ghi "Buổi 1.", "Buổi 2." (trước là "1.", "2."); nút đổi thành "+ Thêm buổi", bấm vào thì ô tên buổi mới điền sẵn số thứ tự (ví dụ "3. "); nút "Bỏ mục" thành "Bỏ buổi".'
      ]
    }
  },
  {
    version: '0.6.58',
    date: '2026-12-11',
    title: 'Bảng xếp hạng "Chăm chỉ"; phiếu ĐRL không phóng lố',
    status: 'production',
    changes: {
      improved: [
        'Bảng xếp hạng: hạng mục "Tập trung" đổi tên thành "Chăm chỉ" (số thẻ học trong ngày).'
      ],
      fixed: [
        'Phiếu Điểm rèn luyện: rê chuột vào hàng tiêu chí / mục con / ô tick không còn phóng to cả hàng lố ra ngoài khung. Hàng đứng yên, chỉ chữ phóng nhẹ tại chỗ (tên neo trái, điểm neo phải) đúng quy tắc chung.'
      ]
    }
  },
  {
    version: '0.6.57',
    date: '2026-12-11',
    title: 'Sự kiện ĐRL: ô Bỏ qua, điểm theo khoa',
    status: 'production',
    changes: {
      improved: [
        'Bảng Chỉnh sự kiện có ô "Bỏ qua": Admin đã xem nhưng bài không ghi rõ, không bổ sung được. Sự kiện rời danh sách Cần điền nhưng vẫn hiện ở lịch (không có ngày thì hiện ở ngày đăng) để Member tự quyết ẩn hay tham gia.',
        'Haiku: sự kiện có nhiều mức điểm theo khoa thì lấy mức chung cho "các khoa còn lại" (thường thấp hơn).'
      ]
    }
  },
  {
    version: '0.6.56',
    date: '2026-12-11',
    title: 'Chỉnh sự kiện: bấm mở bài gốc',
    status: 'production',
    changes: {
      improved: [
        'Bảng Chỉnh sự kiện ĐRL có nút "Mở bài gốc ↗" cạnh ô Link: bấm là mở bài Facebook trên trình duyệt (ô Link vẫn sửa được).'
      ]
    }
  },
  {
    version: '0.6.55',
    date: '2026-12-11',
    title: 'Sự kiện ĐRL: quét bằng tiện ích, lưu cơ sở dữ liệu, danh sách 3 nhóm',
    status: 'production',
    changes: {
      improved: [
        'Sự kiện ĐRL lưu trong cơ sở dữ liệu của web (thay trang "Sự kiện ĐRL" của sheet), chỉ giữ bài có điểm rèn luyện. Admin chỉnh sự kiện được cả trên web lẫn app.',
        'Nút Cập nhật sự kiện (app Mac): lấy file drl-….json mới nhất tiện ích MyHome xuất trong Tải về; chưa có file mới thì mở Cốc Cốc cho tiện ích tự quét (5 bài · An toàn · tất cả CLB) rồi chờ file. Chỉ lấy bài có key ĐRL, bỏ bài đã có, Haiku điền số điểm, tiêu chí, ngày.',
        'Phòng khách › Sự kiện: danh sách chia Sắp diễn ra · Đang diễn ra · Đã kết thúc. Admin bấm tên sự kiện để chỉnh, và có danh sách "Cần điền" cho bài Haiku chưa điền đủ.',
        'Quét sự kiện ĐRL: 2 trang CLB liên tiếp không đọc được hoặc chỉ ra 1 bài thì dừng ngay và báo "Facebook đang hạn chế: dừng ở CLB N, quét lại sau", không chờ 2 phút mỗi trang nữa (trang không trả lời chỉ chờ tối đa 1 phút).',
        'Báo cáo quét khi chưa bật Haiku ghi "Bài có key ĐRL: N" thay cho "Sự kiện có điểm rèn luyện" và "Cần xem lại".'
      ],
      added: [
        'Quét sự kiện ĐRL chạy được trên trình duyệt (Cốc Cốc/Chrome) có tiện ích MyHome 1.1.0: Admin bấm Cập nhật ở Phòng khách, tiện ích mở Facebook trong một cửa sổ riêng bằng đăng nhập Facebook thật của trình duyệt; máy chủ (Cloud Function drlWriteTab, chỉ Admin) ghi kết quả vào sheet ĐRL.',
        'Phần đọc bài bắt thêm dữ liệu Facebook tải về bằng fetch và lúc Facebook đọc kết quả, để không chỉ đọc được bài có sẵn lúc mở trang.'
      ]
    }
  },
  {
    version: '0.6.54',
    date: '2026-12-11',
    title: 'Thư viện: thẻ Tài liệu có buổi tự thêm; quét ĐRL kiểu mới',
    status: 'production',
    changes: {
      added: [
        'Thư viện: thẻ có tên bắt đầu bằng "Tài liệu:" là tài liệu chung của học phần, không theo lịch HIU. Có sẵn Buổi 1, Admin bấm "+ Thêm buổi" để thêm (ô tên tự điền số thứ tự), bấm đôi để đặt tên chương/bài. Mỗi buổi có đủ dãy nút như buổi học của giảng viên (Soạn, Slide, Photo, Ghi âm, Obsidian, Doc, Anki).'
      ],
      improved: [
        'Phòng khách: khi Admin bấm Cập nhật sự kiện ĐRL, dòng tiến trình chỉ ghi "Đang quét: 11/37 CLB" (bỏ tên CLB) và thêm dòng "Thời gian: 03:25" chạy từng giây và dòng "Bài mới: 2" (số bài mới nhắc ĐRL tìm được). Giữa hai trang CLB nghỉ ngẫu nhiên 0–5 giây cho giống người dùng.',
        'Sheet ĐRL gọn lại: chỉ còn Danh sách CLB và trang của từng CLB (bỏ Hôm nay, Nhật kí, Dữ liệu, Dữ liệu script; đã sao lưu cả file). Lịch đọc trang tổng "Sự kiện ĐRL"; trong lúc chưa bật phần Haiku điền bảng thì lịch chưa có sự kiện ĐRL (các tích "đã tham gia" vẫn giữ).',
        'Quét sự kiện ĐRL kiểu mới: mỗi CLB một trang tính riêng (tên theo STT). Lần đầu lấy 20 bài đầu (cả bài ghim), các lần sau gặp 2 bài cũ liên tiếp thì dừng (tối đa 20 bài). Nhận bài cũ bằng link bài hoặc giờ đăng tới từng giây. Bài có key ĐRL (không phân biệt hoa thường, dấu) tạm thời chỉ gắn cờ "Có key ĐRL" để Admin kiểm tra (phần Haiku điền số điểm, tiêu chí, ngày đã viết sẵn, chưa bật). Xong báo: Đã quét, Thời gian, Bài mới, Sự kiện có điểm rèn luyện, Cần xem lại.'
      ]
    }
  },
  {
    version: '0.6.53',
    date: '2026-12-10',
    title: 'Bảng xếp hạng, hạn mức mới và chống gian lận học thẻ',
    status: 'production',
    changes: {
      added: [
        'Phòng khách → Sự kiện: Bảng xếp hạng 3 hạng mục Tập trung (số thẻ học), Kỉ luật (số phút luyện tập), Bền bỉ (số lửa). Tính mỗi đêm cho ngày hôm trước, mỗi hạng mục 10 người (User và Member chung một bảng), hiện tên lót và tên. Công khai, Khách cũng xem được.',
        'Phòng tập có giới hạn thời gian mỗi ngày: Khách 10 phút, User 30 phút, Member trở lên không giới hạn. Chỉ tính lúc đang làm bài; Thi đấu không tính.',
        'Chống gian lận khi học thẻ (User, Member): lật hoặc chọn đáp án dưới 0,5 giây thì thẻ đó không được tính. 10 thẻ nhanh liên tiếp là 1 lần vi phạm: lần 1 nhắc nhở, lần 2 cảnh cáo, lần 3 đưa Tập trung, Kỉ luật, Bền bỉ về 0, lần 4 khoá tài khoản 24 giờ. Thứ Hai tính lại từ đầu.'
      ],
      improved: [
        'Giữ lửa: đạt 1 trong 3 mục tiêu trong ngày là giữ lửa: học/ôn 50 thẻ, hoặc 20 phút học, hoặc 20 phút luyện tập ở Phòng tập. Bảng chuỗi ngày có thêm cột Luyện tập.',
        'User học được 200 + 20 × lửa thẻ mỗi ngày (trước là 100 + 20 × (lửa − 1)), cộng quà nếu có.',
        'Khách học thử 20 câu đầu mỗi bài (trước là 10). User xem được 50 kết quả Tra cứu mỗi ngày (trước là 10).',
        'Thư viện: Khách bấm vào bất kỳ tài nguyên, thư mục nào cũng báo "Chỉ dành cho Member".',
        'Phòng tập có đồng hồ giờ luyện tập hôm nay ở góc dưới trái, giống Phòng học (Khách, User ghi kèm giới hạn).',
        'Toàn web: rê chuột vào nút, link, tab, ô chọn thì phóng 8% kiểu macOS; thẻ có nội dung (thẻ học phần, bộ thẻ) đứng yên, chỉ chữ bên trong phóng to.'
      ]
    }
  },
  {
    version: '0.6.52',
    date: '2026-12-10',
    title: 'Phòng tập: chọn chế độ Bắt đầu, Luyện tập, Thi đấu',
    status: 'production',
    changes: {
      added: [
        'Phòng tập Giải phẫu: chọn lần lượt Chế độ → Tác giả (Netter, Gray\'s) → Bộ thẻ (chương) → Bắt đầu.',
        'Màn Phòng tập: cạnh mỗi khối bài có thông tin; Tính nhẩm hiện dấu vô cực, Giải phẫu / Giải phẫu chức năng / Sinh lý hiện Hình và Câu hỏi.',
        'Chế độ Bắt đầu: không đếm giờ; chọn đúng thì qua câu mới, chọn sai thì hiện đỏ và bấm lại đến khi đúng.',
        'Chế độ Thi đấu: người mở phòng (đăng nhập) hiện mã QR, ai quét cũng vào chơi được chỉ cần khai tên. Mỗi trận 20 câu, mỗi câu 10 giây; chọn đúng được số giây còn lại, chọn sai 0 điểm; mọi người chọn xong thì qua câu mới. Máy người mở phòng chỉ hiện câu hỏi và bảng điểm.'
      ],
      improved: [
        'Chế độ Luyện tập: mỗi câu đếm ngược 15 giây (trước là 10 giây).',
        'Màn chọn: nhãn sát lề trái, chương xếp một cột, mỗi chương ghi số hình và số câu (ví dụ 72 hình, 254 câu hỏi); ô Tất cả nằm cuối như cột Tổng: chọn từ 2 chương trở lên thì cộng các chương đã chọn, còn lại cộng cả bộ.',
        'Tên bài (Giải phẫu…) nằm giữa; nút cài đặt to hơn, ẩn tới khi rê chuột. Mod cũng thêm, sửa, ẩn câu Phòng tập được (chỉ Admin xoá); tài khoản khác không có nút.'
      ]
    }
  },
  {
    version: '0.6.51',
    date: '2026-12-09',
    title: 'Phòng tập: tải nhanh, tốn ít lượt đọc Firebase',
    status: 'production',
    changes: {
      improved: [
        'Phòng tập: câu hỏi gom theo chương, mở Phòng tập chỉ đọc 1 lượt mục lục; chương đã học máy nhớ, chưa đổi thì không tải lại.',
        'Hình câu hỏi chuyển sang Firebase Storage, nén nhẹ (~60 KB/hình) và không tính vào lượt đọc. Học tới câu nào thì tải sẵn hình 2 câu kế tiếp, không tải cả chương.',
        'Cài đặt Phòng tập: thêm nút "Đóng gói lại câu hỏi" (gom câu theo chương, chuyển hình sang Storage). Thêm, sửa, ẩn, xoá câu thì gói tự cập nhật.'
      ]
    }
  },
  {
    version: '0.6.50',
    date: '2026-12-09',
    title: 'Phòng tập: chọn bộ thẻ và chương để học',
    status: 'production',
    changes: {
      added: [
        'Phòng tập Giải phẫu: trước khi bấm Sẵn sàng, chọn bộ thẻ (Netter, sau này Grays) rồi tick chương muốn học: Tất cả, một chương, hay vài chương (vd chương 2 và 4). Mỗi chương hiện số câu; máy nhớ lựa chọn cho lần sau.',
        'Làm xong một lượt có thêm nút "Chọn chương khác".',
        'Phòng tập Giải phẫu: thêm bộ thẻ Gray\'s (11 chương, 3.692 câu trắc nghiệm kèm hình), chọn bộ Gray\'s rồi tick chương như bộ Netter.'
      ]
    }
  },
  {
    version: '0.6.49',
    date: '2026-12-09',
    title: 'Phòng tập: ảnh câu hỏi hiện đủ, ảnh to nằm giữa màn hình',
    status: 'production',
    changes: {
      improved: [
        'Phòng tập: lựa chọn dạng "Tiếng Việt (English)" hiện thành 2 cột thẳng hàng, chữ tiếng Anh màu nhạt hơn.',
        'Cài đặt Phòng tập: câu đã lưu có thêm nhãn tên thẻ cạnh nhãn Trắc nghiệm (vd "Các lỗ ở nền sọ: Nhìn từ trên xuống").',
        'Làm bài Phòng tập: tên thẻ tiếng Việt hiện ngay trên câu hỏi.',
        'Cài đặt Phòng tập: bấm tên thẻ để xem cả bộ câu của thẻ đó; nút "Ẩn bộ này" để bộ câu không ra khi làm bài; nút "Bộ đã ẩn" xem các bộ đã ẩn (ảnh + tên + số câu) và Hiện lại.'
      ],
      fixed: [
        'Cài đặt Phòng tập: ảnh nhỏ ở câu đã lưu hiện đủ cả hình, không còn bị cắt mất phần dưới.',
        'Bấm ảnh nhỏ để xem to: ảnh nằm giữa màn hình và vừa khung nhìn, không còn bị đẩy xuống dưới chỉ thấy phần trên.',
        'Ảnh nhỏ theo đúng dáng ảnh (ảnh dọc thì ô dọc), to hơn, không còn hai bên trắng.',
        'Ảnh to chiếm gần hết màn hình; bấm vào ảnh để xem cỡ gốc cho nét (cuộn được), bấm ra ngoài hoặc Esc để đóng.'
      ]
    }
  },
  {
    version: '0.6.48',
    date: '2026-12-07',
    title: 'Phòng tập: ảnh nhỏ ở câu đã lưu, Esc đóng hộp cài đặt',
    status: 'production',
    changes: {
      improved: [
        'Cài đặt Phòng tập: câu đã lưu có ảnh nhỏ bên trái, bấm vào xem ảnh to (bấm bất kỳ đâu hoặc Esc để đóng).',
        'Cài đặt Phòng tập: bấm Esc là đóng hộp, như nút ×. Đang mở hộp hỏi xác nhận (Xoá…) hoặc ảnh to thì Esc chỉ đóng cái đó.'
      ]
    }
  },
  {
    version: '0.6.47',
    date: '2026-12-06',
    title: 'Phòng tập: sửa câu đã lưu, sửa prompt tạo câu hỏi',
    status: 'production',
    changes: {
      added: [
        'Cài đặt Phòng tập: câu đã lưu có nút bút chì để sửa nội dung, đáp án đúng (bấm chữ cái A–D), đổi / bỏ ảnh và đổi mục (lỡ lưu nhầm Xương thì chuyển sang Cơ…).',
        'Ô "Prompt tạo câu hỏi" để sửa thẳng lời dặn gửi Claude; máy nhớ bản anh sửa, có nút Khôi phục mặc định.'
      ],
      removed: ['Bỏ phần giải thích: câu đã lưu không hiện, câu tạo mới không có giải thích.']
    }
  },
  {
    version: '0.6.46',
    date: '2026-12-06',
    title: 'Phòng tập: vừa một màn hình điện thoại, ảnh nét hơn',
    status: 'production',
    changes: {
      added: ['Bấm tên bài (Giải phẫu…, hoặc Lv ở Tính nhẩm) để phóng to bài tập đầy màn hình, ẩn thanh đầu trang và khoá cuộn; bấm lại để thu về.'],
      improved: [
        'Giải phẫu, Sinh lý… trên điện thoại: ảnh, câu hỏi và 4 lựa chọn vừa một màn hình, không phải kéo lên kéo xuống; khung ảnh giữ cỡ cố định nên màn hình không nhảy khi đổi câu.',
        'Mỗi câu có 10 giây (trước là 8 giây).',
        'Ảnh câu hỏi nét hơn: lưu cạnh dài tới 2000px (trước 1200px), chất lượng cao hơn; file PDF được vẽ ở độ phân giải cao (trước chỉ 72 dpi nên nhòe). Ảnh đã lưu trước đây giữ nguyên, muốn nét thì tạo lại.'
      ],
      removed: ['Bỏ phần giải thích hiện ra khi chọn sai (màn hình không nhảy).', 'Bỏ nút "‹ Chọn bài": muốn chọn bài khác thì bấm tab Phòng tập trên thanh đầu trang.']
    }
  },
  {
    version: '0.6.45',
    date: '2026-12-06',
    title: 'Phòng tập: chọn bài trước, ảnh cạnh câu hỏi',
    status: 'production',
    changes: {
      improved: [
        'Vào Phòng tập chỉ hiện 4 khối bài tập; chọn bài thì các khối ẩn đi để chỗ cho câu hỏi, bấm "‹ Chọn bài" để quay lại (Tính nhẩm: bấm Tạm dừng mới hiện nút này).',
        'Giải phẫu, Sinh lý…: bấm Sẵn sàng thì đếm ngược 5 giây như Tính nhẩm.',
        'Câu có ảnh: trên máy tính ảnh bên trái, câu hỏi bên phải; trên điện thoại ảnh trên, câu hỏi dưới.',
        'Giải phẫu chỉ có câu trắc nghiệm kèm ảnh: làm bài chỉ ra câu trắc nghiệm có ảnh; tạo câu hỏi ở Giải phẫu phải có ảnh và câu nào cũng gắn ảnh. Các mục khác chỉ ra câu trắc nghiệm.'
      ],
      fixed: ['Tính nhẩm: 3 chấm về lại góc phải khi chưa bắt đầu (trước bị kéo vào giữa).']
    }
  },
  {
    version: '0.6.44',
    date: '2026-12-06',
    title: 'Phòng tập: đồng hồ đếm ngược, bộ đếm câu lên hàng trên',
    status: 'production',
    changes: {
      improved: [
        'Tính nhẩm: bỏ thanh ngang hết giờ, thay bằng đồng hồ đếm ngược (số giây) dưới 3 chấm, còn 3 giây thì đổi màu. Bộ đếm câu đúng/sai lên giữa hàng Lv; câu hỏi cách xa dòng thông tin hơn.',
        'Giải phẫu, Sinh lý…: bộ đếm câu lên giữa hàng tên mục, câu hỏi cách xa dòng trên hơn; thêm đồng hồ đếm ngược 8 giây mỗi câu. Chọn đúng hiện xanh 1,5 giây, chọn sai hoặc hết giờ hiện đỏ kèm đáp án đúng 2 giây, rồi tự qua câu khác.'
      ]
    }
  },
  {
    version: '0.6.43',
    date: '2026-12-06',
    title: 'Phòng tập: chỉ tạo câu trắc nghiệm, Cài đặt chia hai cột',
    status: 'production',
    changes: {
      improved: [
        'Tạo câu hỏi ở Phòng tập giờ chỉ soạn câu trắc nghiệm (không còn thẻ lật).',
        'Hộp Cài đặt Phòng tập chia hai cột: bên trái là Câu hỏi (ảnh hiện to), bên phải là Đáp án và các câu Claude soạn; mỗi cột cuộn riêng.',
        'Lưu bị chặn quyền thì báo rõ và giữ nguyên câu để bấm Lưu lại.'
      ]
    }
  },
  {
    version: '0.6.42',
    date: '2026-12-06',
    title: 'Phòng tập: câu hỏi Giải phẫu, Sinh lý do Claude soạn',
    status: 'production',
    changes: {
      added: [
        'Phòng tập, mục Giải phẫu, Giải phẫu chức năng, Sinh lý: Admin bấm bánh răng, thả ảnh (JPG, PNG, GIF, SVG, HEIC, RAW, PDF) hoặc dán chữ vào "Câu hỏi", dán "Đáp án", bấm Tạo câu hỏi. Claude soạn nhiều câu gồm cả thẻ lật và trắc nghiệm; bấm vào chữ để sửa câu hỏi, lựa chọn, đáp án đúng trước khi Lưu; chọn được model Claude; xoá được câu đã lưu. Tạo câu hỏi chạy trên app Mac.',
        'Ai cũng học được câu đã lưu: bấm Sẵn sàng, câu ra theo thứ tự xáo, trắc nghiệm chọn đáp án, thẻ lật bấm Lật thẻ rồi Nhớ rồi / Chưa nhớ. Ảnh nén khoảng 200 KB, lưu cùng ảnh thẻ Anki.',
        'Sao lưu dữ liệu có thêm câu hỏi Phòng tập.'
      ]
    }
  },
  {
    version: '0.6.41',
    date: '2026-12-06',
    title: 'iPhone: hết đứng trang ở Phòng khách',
    status: 'production',
    changes: {
      fixed: [
        'iPhone không còn đứng khoảng 20 giây mỗi lần lịch tháng vẽ lại: phần co chữ tên sự kiện trong ô lịch trước đây bắt trình duyệt tính lại cả trang ~700 lần, giờ chỉ vài lần (nhanh hơn khoảng 150 lần).'
      ]
    }
  },
  {
    version: '0.6.40',
    date: '2026-12-06',
    title: 'Mở web nhanh hơn trên iPhone và app Mac',
    status: 'production',
    changes: {
      improved: [
        'Trên iPhone, Safari và app Mac: dữ liệu về nhanh, không còn chờ 10–30 giây mỗi lần đọc (lách lỗi của Safari từ bản 26.4).',
        'Lúc mở trang chỉ tải những gì cần để hiện Phòng khách; chương trình học, thứ tự học phần và đếm người online tải sau khi trang đã hiện.'
      ]
    }
  },
  {
    version: '0.6.39',
    date: '2026-12-06',
    title: 'iPhone: hết đứng trang sau khi mở',
    status: 'production',
    changes: {
      fixed: [
        'iPhone không còn bị đứng 10–20 giây sau khi trang hiện: web không nạp sẵn khung đăng nhập Google nữa, chỉ tải khi bấm "Tiếp tục với Google".'
      ]
    }
  },
  {
    version: '0.6.38',
    date: '2026-12-06',
    title: 'iPhone: hết trang trắng lúc mở web',
    status: 'production',
    changes: {
      fixed: [
        'Trên iPhone (và Safari, điện thoại), web không còn trắng khoảng 10 giây lúc mở: trước đây phải chờ tải xong khung đăng nhập Google rồi mới vẽ trang, giờ trang hiện ngay, khung đăng nhập được nạp ngầm sau.'
      ]
    }
  },
  {
    version: '0.6.37',
    date: '2026-12-06',
    title: 'Ghé thăm: phản hồi ngay khi bấm',
    status: 'production',
    changes: {
      improved: [
        'Bấm "Ghé thăm chút thôi": nút đổi ngay thành "Đang mở…" để biết web đã nhận lệnh; khách mở lần đầu thì bảng sự kiện ĐRL tải song song, không chờ dữ liệu khác.',
        'Thêm chế độ đo tốc độ: mở web với ?debug=1 (vd thanhhoang.web.app/?debug=1) thì góc dưới hiện thời gian từng bước và lỗi nếu có, để chụp màn hình gửi lại.'
      ]
    }
  },
  {
    version: '0.6.36',
    date: '2026-12-06',
    title: 'Sự kiện ĐRL: nhãn "Sắp bắt đầu"; mở trang nhanh hơn',
    status: 'production',
    changes: {
      added: [
        'Thẻ sự kiện ĐRL có thêm nhãn cam "Sắp bắt đầu" cho sự kiện bắt đầu trong 3 ngày tới (ghi "ngày mai" hoặc "còn 2/3 ngày"); nhãn xanh "Đang diễn ra" giữ như cũ.'
      ],
      improved: [
        'Nhãn trạng thái tách thành một hàng riêng ngay dưới tên sự kiện: Tiêu đề → nhãn (Đang diễn ra / Sắp bắt đầu) → điểm, tiêu chí, học kì, link và các ô check như cũ.',
        'Mở web nhanh hơn trên iPhone/iPad: trang hiện ngay bằng font hệ thống (không chờ font Google), kết nối sẵn tới máy chủ dữ liệu và App Check; bộ nhớ dữ liệu trên iPhone/iPad dùng chế độ một tab cho nhẹ.',
        'Mở trang nhẹ hơn trên mọi máy (web, Android, iPhone): nhật ký phiên bản (khoảng một phần tư code lúc mở trang) chuyển sang tải sau khi trang đã hiện.'
      ]
    }
  },
  {
    version: '0.6.35',
    date: '2026-12-05',
    title: 'Thư viện: bấm chép SĐT/email, bấm tên xem ảnh giảng viên',
    status: 'production',
    changes: {
      added: [
        'Thẻ học phần ở Thư viện: rê chuột vào tên, SĐT hoặc email thì chữ phóng nhẹ; bấm SĐT/email để chép (SĐT chép dạng số liền) và hiện thông báo "Đã chép…".',
        'Rê chuột vào tên giảng viên khoảng nửa giây thì ảnh hiện nổi giữa màn hình trên nền mờ tối (hiện trọn ảnh, không cắt, cỡ vừa), rời tên thì ảnh ẩn; bấm tên thì ảnh hiện ngay và giữ đến khi bấm ra ngoài, bấm vào ảnh hoặc Esc. Chưa có ảnh thì rê chuột không hiện gì, bấm thì có thông báo nhỏ "Chưa có ảnh". Ảnh đặt trong src/assets/giang-vien/ theo tên không dấu (ví dụ tran-thi-diep.jpg).'
      ]
    }
  },
  {
    version: '0.6.34',
    date: '2026-12-05',
    title: 'Lửa động và bảng chuỗi giữ lửa',
    status: 'production',
    changes: {
      added: [
        'Bấm vào 🔥 trên thanh điều hướng hiện bảng chuỗi giữ lửa: mỗi dòng có STT, ngày (dd/mm), số thẻ đã học và giờ học; ngày đã giữ lửa có 🔥 và chữ đậm.'
      ],
      improved: [
        'Lửa toả sáng nhấp nháy và có tàn lửa bay lên; hôm nay đã giữ lửa thì sáng hơn, tàn bay nhanh hơn.',
        'Thư viện: thẻ học phần hiện SĐT và email ngay sau tên giảng viên, chia 3 cột Tên | SĐT | Email thẳng hàng; trên điện thoại thì xếp dọc. Đã nạp SĐT/email giảng viên Học kỳ 5.'
      ]
    }
  },
  {
    version: '0.6.33',
    date: '2026-12-05',
    title: 'Cập nhật sự kiện ĐRL: chỉ báo số sự kiện mới, bỏ bài đăng lại',
    status: 'production',
    changes: {
      improved: [
        'Bấm Cập nhật sự kiện ĐRL xong chỉ báo "Sự kiện mới: +3" (không liệt kê tên, vì lịch bên dưới đã có).',
        'Quét ĐRL bỏ bài đăng lại: dòng mới trùng Bắt đầu, Kết thúc, Số điểm, Tiêu chí và chung ≥ 2 từ khoá trong tên với sự kiện đã có thì không ghi vào sheet (báo "bỏ qua N bài đăng lại"); Claude cũng được xem danh sách sự kiện đã có để bỏ bài trùng.',
        'Bài đăng lại đã có trong sheet (không xoá dòng): web gộp thành 1 sự kiện ở lịch, danh sách và Điểm rèn luyện, hiện bài cũ nhất; tick trên bài nào cũng tính cho cả nhóm, không cộng/trừ 2 lần.'
      ]
    }
  },
  {
    version: '0.6.32',
    date: '2026-12-05',
    title: 'Sự kiện ĐRL chỉ tải lại khi Admin bấm Cập nhật',
    status: 'production',
    changes: {
      improved: [
        'Bỏ việc web tự tải lại sheet sự kiện ĐRL mỗi 30 phút. Admin bấm Cập nhật (app Mac): quét fanpage CLB xong → tải lại sheet → tải xong mới báo "Đã cập nhật sự kiện".',
        'Dòng "Sự kiện cập nhật lúc …" giờ là lúc Admin cập nhật xong gần nhất (giống nhau ở mọi tài khoản), không còn là giờ máy tải sheet.',
        'Máy/tài khoản khác: mở tab thì đọc giờ cập nhật 1 lần, chỉ tải lại sheet khi Admin đã cập nhật sau lần tải trước. Lưu trong Chỉnh sự kiện cũng tính là một lần cập nhật.'
      ]
    }
  },
  {
    version: '0.6.31',
    date: '2026-12-05',
    title: 'Chỉnh sự kiện ĐRL lưu thẳng vào Google Sheet; bánh răng ẩn, hiệu ứng phóng nhẹ, tick xanh giữ 2 giây',
    status: 'production',
    changes: {
      improved: [
        'Bánh răng chỉnh sự kiện ĐRL (Admin) to hơn, nằm giữa khoảng trống dưới ô ngày; bình thường ẩn, rê chuột đúng chỗ bánh răng mới hiện (điện thoại: luôn hiện mờ).',
        'Thẻ sự kiện ĐRL: rê chuột vào chip (+3, TC, HK, Xem bài gốc), ô check, bánh răng thì phóng nhẹ kiểu macOS.',
        'Tick ô check: dấu tick màu xanh lá; tick Đã tham gia / Sự kiện trùng / Ẩn sự kiện thì ô đó (cả chữ) mờ dần trong 2 giây rồi biến mất, sau đó cả thẻ mờ dần thêm 2 giây rồi ẩn.',
        'Sheet ĐRL là bảng chính: Admin bấm Lưu trong "Chỉnh sự kiện" thì ghi thẳng vào dòng có cùng Link bài trong tab "Dữ liệu script" (chỉ trên app Mac; web báo "Chỉ lưu được trên app Mac"). Bỏ bản chỉnh lưu trên Firebase và nút "Về như sheet".',
        'Sheet thêm cột "Cách tính": ghi "Trừ nếu không tham gia" thì chưa tick Đã tham gia sẽ bị trừ điểm (vd Khám sức khoẻ −5); để trống = cộng khi tham gia.'
      ]
    }
  },
  {
    version: '0.6.30',
    date: '2026-12-05',
    title: 'Điểm rèn luyện theo phiếu ĐRL, tên sự kiện trong ô lịch, Admin chỉnh sự kiện',
    status: 'production',
    changes: {
      improved: [
        'Tab Sự kiện: khung Deadline bên phải đổi thành "Điểm rèn luyện" (trước là tab con trong khung lịch); bỏ thanh tab con, khung lịch luôn là lịch sự kiện. Tab Lịch học vẫn là Deadline.',
        'User/Guest cũng thấy đủ khung Điểm rèn luyện và 4 ô check sự kiện: tick, chọn mức, nhập số đều được và điểm tính lại ngay (bản xem thử), nhưng không lưu — tải lại trang là mất. Chỉ Member trở lên mới lưu.',
        'User/Guest bấm tab Lịch học thì chuyển sang được: lịch tháng trống, có dòng "Lịch học chỉ hỗ trợ tài khoản Member" (trước bị chặn, ở lại tab Sự kiện). Tải lại trang thì về tab Sự kiện.',
        'Admin có bánh răng nhỏ dưới ô ngày của mỗi sự kiện ĐRL: chỉnh Tên, Số điểm, Tiêu chí, Học kì, Bắt đầu, Kết thúc, Link và Cách tính (Cộng điểm khi tham gia / Trừ điểm nếu KHÔNG tham gia); "Về như sheet" bỏ bản chỉnh. Bản chỉnh áp cho mọi tài khoản.',
        'Sự kiện kiểu "Trừ điểm nếu không tham gia" (ví dụ Khám sức khoẻ): chip ghi "-5 nếu không tham gia"; chưa tick "Đã tham gia" thì học kì đó tự trừ điểm ở tiêu chí của sự kiện (ghi "chưa tham gia"), tick "Đã tham gia" thì không trừ.',
        'Ô lịch tab Sự kiện hiện 6 chữ đầu tên từng sự kiện ĐRL của ngày đó (thay cho chữ "Sự kiện"); nhiều sự kiện thì mỗi sự kiện một dòng. Chữ tự co cho vừa ô, thấy khoảng 2–3 chữ rồi "…".',
        'Theo dõi Điểm rèn luyện theo đúng phiếu đánh giá ĐRL của HIU: mỗi học kì là các hàng Tiêu chí 1 (Ý thức học tập) /40, Tiêu chí 2 (Chấp hành nội quy) /40, Tiêu chí 3 (Hoạt động ngoại khoá) /20, Tiêu chí 4 (Công dân, cộng đồng) /10, Tiêu chí 5 (Nỗ lực, thành tích) /10, Điểm thưởng /10, Điểm trừ; đầu học kì là Tổng /100 kèm xếp loại.',
        'Bấm một tiêu chí để mở các mục con của phiếu (ví dụ Tiêu chí 1: Kết quả học tập, Điểm học tập tăng, Bị cấm thi, Tham gia hoạt động NCKH/học thuật, CLB học thuật); bấm mục con để xem mức điểm và chọn/tick/nhập (ví dụ Kết quả học tập: 3.6 - 4 (26 điểm) … 0 - 1.99 (0 điểm)). Lưu ngay, nhớ mục đang mở.',
        'Sự kiện tick "Đã tham gia" tự cộng vào mục hoạt động của tiêu chí đó (kèm link, bấm × để bỏ). Mỗi tiêu chí (kể cả Điểm thưởng, Điểm trừ) có hàng "Khác" ở cuối, ô nhập điểm hiện luôn trên hàng, không cần bấm mở. Mỗi mục, mỗi tiêu chí không quá mức tối đa (đạt tối đa thì số điểm to hơn, màu xanh lá), tổng không quá 100. Cuối khung có 4 dòng hướng dẫn ngắn. Mặc định Tiêu chí 2: 30, Tiêu chí 4: 5. Các hàng gọn, không gạch ngang.'
      ]
    }
  },
  {
    version: '0.6.29',
    date: '2026-12-05',
    title: 'Sự kiện ĐRL: một danh sách, ô check cho mọi tài khoản',
    status: 'production',
    changes: {
      improved: [
        'Tab Sự kiện chỉ còn một danh sách sự kiện ĐRL ngay dưới dòng ngày (trước đây hiện trùng hai lần). Chọn hôm nay: hiện mọi sự kiện đang và sắp diễn ra; bấm sang ngày khác: chỉ sự kiện của ngày đó.',
        'Tài khoản User và Guest cũng thấy 4 ô check; bấm vào thì báo "Chức năng này chỉ dành cho Member" (không lưu).',
        'Ô check lưu riêng từng tài khoản: Member A ẩn sự kiện thì Member B vẫn thấy.'
      ]
    }
  },
  {
    version: '0.6.28',
    date: '2026-12-04',
    title: 'Sự kiện ĐRL: ô check, Theo dõi điểm rèn luyện, nút Cập nhật',
    status: 'production',
    changes: {
      added: [
        'Mỗi sự kiện ĐRL có 4 ô check cho Member: Đã đăng kí (vẫn hiện), Đã tham gia, Sự kiện trùng, Ẩn sự kiện (ẩn khỏi lịch). Nút "Hiện N sự kiện đã ẩn" để xem lại và bỏ tick.',
        'Tab con "Theo dõi Điểm rèn luyện" trong tab Sự kiện: cộng điểm các sự kiện Đã tham gia, chia theo học kì và tiêu chí, có tên hoạt động và link bài gốc.',
        'Admin: nút "Cập nhật" ở tab Sự kiện (chỉ app Mac) quét fanpage CLB trong cửa sổ Facebook riêng, nhờ Claude Sonnet điền bảng các bài mới rồi ghi vào tab "Dữ liệu script".'
      ],
      improved: [
        'Sự kiện khi bấm ngày hiện y như danh sách dưới lịch (ô ngày, điểm, tiêu chí, học kì), bỏ các đường kẻ ngang ở tab Sự kiện.',
        'Lịch sự kiện đọc tab "Dữ liệu script" thay cho tab "Dữ liệu" của Muse.',
        'Dòng chữ nhỏ "… cập nhật lúc …" nằm hàng trên, nút Cập nhật hàng dưới (căn phải), ở cả tab Sự kiện và Lịch học.'
      ]
    }
  },
  {
    version: '0.6.27',
    date: '2026-12-04',
    title: 'Tab Sự kiện: số ngày ngang Lịch học, thẻ sự kiện gọn',
    status: 'production',
    changes: {
      improved: [
        'Tab Sự kiện (Phòng khách): số ngày trong ô lịch nằm cùng độ cao với tab Lịch học, chữ "Sự kiện" ở chỗ tên học phần.',
        'Sự kiện điểm rèn luyện (khi bấm ngày và danh sách dưới lịch) gọn hơn: dòng đầu là tên sự kiện, dòng dưới là các thẻ riêng điểm (+1), tiêu chí (TC3), học kì (HKII) và Xem bài gốc. Bỏ đoạn trích bài viết, tên CLB và dòng "và N trang khác chia sẻ".'
      ]
    }
  },
  {
    version: '0.6.26',
    date: '2026-12-04',
    title: 'Sửa: tab Sự kiện chưa hiện sự kiện ĐRL',
    status: 'production',
    changes: {
      fixed: [
        'Tab Sự kiện (Phòng khách) không hiện sự kiện điểm rèn luyện dù bảng tổng hợp đã chia sẻ: Google gộp nhầm hơn chục dòng đầu của bảng vào dòng tiêu đề nên web không đọc được ngày Bắt đầu/Kết thúc. Nay web bắt Google lấy đúng 1 dòng tiêu đề.'
      ]
    }
  },
  {
    version: '0.6.25',
    date: '2026-12-04',
    title: 'Sự kiện điểm rèn luyện, tên học phần trong ô lịch',
    status: 'production',
    changes: {
      added: [
        'Phòng khách, tab Sự kiện: hiện sự kiện có điểm rèn luyện (ĐRL) lấy từ bảng tổng hợp bài đăng của các CLB. Dưới lịch là danh sách sự kiện đang diễn ra và sắp diễn ra: ngày, tên sự kiện, CLB, điểm + tiêu chí (vd +3 TC3; điểm trừ như -5 tô đỏ), học kì và link mở bài Facebook. Nhiều trang chia sẻ cùng một sự kiện thì gom thành một mục. Ngày có sự kiện ghi chữ nhỏ "Sự kiện" dưới số ngày, bấm vào xem tóm tắt nội dung. Dòng giờ quét đổi thành "Sự kiện cập nhật lúc …". Mọi tài khoản đều xem được.'
      ],
      improved: [
        'Lịch học (Phòng khách): tên học phần trong ô ngày nay nằm ngay dưới các chấm sáng/chiều/tối, căn giữa, hiện tên đầy đủ (vd Vận động trị liệu), mỗi học phần 1 dòng (ngày 2 môn hiện 2 dòng, cả trên điện thoại). Tên dài thì chữ tự nhỏ lại cho vừa ô; ô hẹp quá (điện thoại) thì dùng tên viết tắt (VĐTL), rê chuột hoặc bấm ngày để xem tên đầy đủ; chấm buổi học giữ như cũ (sáng trên, chiều ngang số ngày, tối dưới), không đè lên chữ.',
        'Lịch học (Phòng khách): dưới số ngày hiện tên học phần của ngày đó. Tên dài được viết tắt theo chữ đầu (Vận động trị liệu → VĐTL, Chẩn đoán hình ảnh → CĐHA), tên ngắn giữ nguyên (Sinh lý, Anh văn II). Máy tính hiện tối đa 2 học phần mỗi ngày, điện thoại hiện 1; bấm vào ngày để xem tên đầy đủ.',
        'Học kỳ theo lịch chính thức của HIU (3 học kỳ mỗi năm): HK1 15/09/2025 – 13/12/2025, HK2 22/12/2025 – 04/04/2026, HK3 13/04/2026 – 25/07/2026, HK4 25/08/2026 – 03/12/2026 (dự kiến), HK5 từ 04/12/2026 (dự kiến). Ngày nghỉ giữa hai học kỳ tính cho học kỳ kế tiếp. Thư viện: danh sách học kỳ hiện ngày bắt đầu – kết thúc; rê chuột vào tên học kỳ cũng thấy ngày.'
      ]
    }
  },
  {
    version: '0.6.24',
    date: '2026-12-04',
    title: 'Học kỳ 5: thêm Năng lực số, ngày học',
    status: 'production',
    changes: {
      added: [
        'Học kỳ 5 có thêm học phần Năng lực số (NLS01, 1 tín chỉ, 28/01–25/02/2027, ThS. Giảng Viên Hạnh) theo lịch học tín chỉ HIU. Học kỳ 5 thành 12 tín chỉ.',
        'Giảng viên Học kỳ 5 có đủ học vị (ThS., TS.) theo lịch HIU.'
      ],
      improved: [
        'Học kỳ 5 và các học phần có ngày bắt đầu – kết thúc (14/12/2026 – 20/03/2027). Từ nay học phần hay ngày học mới thêm trong code sẽ tự được bổ sung lên database khi Admin mở web (thêm giảng viên còn thiếu, thêm học vị / SĐT / email còn trống; không xoá, không đổi dữ liệu khác).'
      ]
    }
  },
  {
    version: '0.6.23',
    date: '2026-12-04',
    title: 'Thư viện: giảng viên học kỳ mới lấy từ TKB',
    status: 'production',
    changes: {
      fixed: [
        'Thư viện chưa có giảng viên Học kỳ 5: nay khi Admin mở Thư viện, giảng viên có trong lịch học (TKB) mà Thư viện chưa có sẽ tự được thêm vào học phần (bỏ qua học kỳ đã xong). Tên lấy kèm học vị, SĐT, email nếu giảng viên đã dạy học phần khác.',
        'Giảng viên có học vị kèm mã số (vd "CK1 (6554). Giảng Viên Văn") nay nhận đúng buổi học trong lịch.',
        'Học kỳ 5 bắt đầu 04/12/2026 (Học kỳ 4 đã thi xong): Học kỳ 5 thành Đang học, Học kỳ 4 thành Đã xong.'
      ]
    }
  },
  {
    version: '0.6.22',
    date: '2026-12-04',
    title: 'Phòng tập: nhân chia, mục Tổng hợp',
    status: 'production',
    changes: {
      added: [
        'Phòng tập có thêm mục Nhân (bấm Cộng trừ / Nhân để đổi, mỗi mục nhớ cấp riêng). 13 cấp: Lv 0–5 bảng cửu chương (2, 3, 5 → 2–5 → 6–9 → 1–5 → 6, 7 → 8, 9), Lv 6–7 2 chữ số × 1 chữ số có nhớ, tích < 100, Lv 8–9 tích > 100, Lv 10–11 3 chữ số × 1 chữ số, Lv 12 2 chữ số × 2 chữ số (một số từ 11 đến 19, được 15 giây). Vẫn không có số 0, không lặp phép vừa ra.'
      ],
      improved: [
        'Phòng tập, phép trừ: cùng số chữ số với phép cộng cùng cấp (vd Lv 9: 568 − 381, Lv 11: 97 − 21 − 55), không còn số bị trừ 4 chữ số. Riêng Lv 1 (11–18 trừ 1 chữ số) và Lv 6 (số dưới 200 trừ 2 chữ số, mượn 2 lần) số bị trừ dài hơn một chữ số để có mượn.',
        'Phòng tập, cộng trừ: Lv 7 và Lv 9 bắt buộc nhớ/mượn đúng 1 lần (trước có câu không nhớ nên dễ hơn cấp dưới). Lv 11–12 (3 số) được 15 giây mỗi câu.',
        'Phòng tập: mục Nhân thành Nhân chia, ra lẫn phép nhân và phép chia chung một cấp. Phép chia đối xứng phép nhân cùng cấp, luôn chia hết: bảng chia (42 ÷ 7), chia 1 chữ số thương 2–3 chữ số (96 ÷ 8, 1416 ÷ 4), Lv 12 chia cho số 11–19 (672 ÷ 14, 15 giây).',
        'Phòng tập có 5 mục: Tổng hợp (mặc định, ra lẫn cả 4 phép, mỗi câu theo luật của phép đó ở cùng cấp, dòng dưới Lv ghi luật câu đang ra) và Cộng, Trừ, Nhân, Chia riêng (khối chọn 2 tầng: trên nút Tính nhẩm là tổng hợp, dưới 4 nút icon + − × ÷)..',
        'Phép nhân Lv 10 (3 chữ số × 1 chữ số) bắt buộc nhớ đúng 1 lần, không còn câu dễ hơn Lv 9.',
        'Phòng tập gọn hơn: bỏ nút Trả lời, Bắt đầu, Dừng. Bấm chữ "Sẵn sàng" thì đếm ngược 5 giây rồi ra câu; trả lời bằng Enter (máy tính) hoặc phím Gửi trên bàn phím (điện thoại). Lúc đang chơi khối chọn bài ẩn đi; nút ở góc phải dưới là tạm dừng (giữ nguyên câu và thời gian còn lại, hiện lại khối chọn bài), bấm ▶ để chơi tiếp; Esc cũng tạm dừng / chơi tiếp, rời tab thì tự tạm dừng. Bấm sang mục khác là thôi lượt đang chơi. Mỗi lần bấm Sẵn sàng là tính lại từ đầu: điểm về 0 và về Lv 0. Điểm hiện dạng phân số: trên là số câu đã trả lời, dưới là ✓ số câu đúng (xanh) và ✗ số câu sai (đỏ).'
      ]
    }
  },
  {
    version: '0.6.21',
    date: '2026-12-04',
    title: 'Phòng tập: thêm phép trừ, 8 giây mỗi câu',
    status: 'production',
    changes: {
      added: [
        'Phòng tập: thêm phép trừ, ra lẫn với phép cộng trong cùng một cấp (mỗi câu ngẫu nhiên cộng hoặc trừ). Phép trừ đối xứng phép cộng của cấp đó (vd Lv 1: 13 − 5, Lv 6: 125 − 68, Lv 11: 141 − 47 − 58), chỗ "nhớ" thành "mượn" đúng ở cột đó.'
      ],
      improved: [
        'Phòng tập: mỗi câu có 8 giây (trước 5 giây).'
      ]
    }
  },
  {
    version: '0.6.20',
    date: '2026-12-03',
    title: 'Phòng tập: tính nhẩm phép cộng 13 cấp',
    status: 'production',
    changes: {
      added: [
        'Phòng tập (tab mới trên thanh đầu trang): game tính nhẩm phép cộng từ Lv 0 (1 chữ số, không nhớ) đến Lv 12 (cộng 3 số có 3 chữ số). Đề do app tự sinh ngẫu nhiên và chấm, không dùng AI: không có số 0, đổi ngẫu nhiên thứ tự các số, không lặp phép vừa ra.',
        'Mỗi câu 5 giây. Đúng 3 câu liên tục lên 1 cấp; sai hoặc hết giờ 3 câu liên tục xuống 1 cấp (không dưới Lv 0). Cấp đang tập nhớ trên máy, lần sau mở lại tập tiếp.'
      ]
    }
  },
  {
    version: '0.6.19',
    date: '2026-12-02',
    title: 'Nhãn mức độ ở góc phải khung Giải thích',
    status: 'production',
    changes: {
      improved: [
        'Phòng học: nhãn mức độ (vd "Nhận biết · Con số / mốc") nằm ở góc trên bên phải khung Giải thích, phần định nghĩa bắt đầu từ dòng đầu như trước.'
      ]
    }
  },
  {
    version: '0.6.18',
    date: '2026-12-02',
    title: 'Tạo câu hỏi gọn hơn, tốn khoảng nửa token',
    status: 'production',
    changes: {
      improved: [
        'Soạn bài, tạo câu hỏi: Claude không chép định nghĩa nữa mà chỉ ghi "Nguồn: <tên mục>", app tự chép nguyên đoạn của mục đó trong bài vào ô Giải thích (không thấy mục thì chép đoạn đã bôi đen). Bỏ nhận xét ✓/✗ cho từng lựa chọn. Lượng chữ Claude phải viết giảm khoảng một nửa.',
        'Phương án nhiễu ưu tiên lấy nội dung gần trong bài hoặc ý nhiễu hợp lý, dễ nhầm thật.',
        'Phòng học: nhãn mức độ nằm ở dòng đầu khung Giải thích, lật thẻ không làm câu hỏi và các lựa chọn nhảy xuống; bỏ ✓/✗ và nhận xét cạnh lựa chọn (thẻ cũ cũng ẩn, dữ liệu giữ nguyên). Soạn bài bỏ các ô nhận xét cạnh lựa chọn.'
      ]
    }
  },
  {
    version: '0.6.17',
    date: '2026-12-02',
    title: 'Bộ câu hỏi: nút Lưu tất cả',
    status: 'production',
    changes: {
      added: [
        'Soạn bài, Bộ câu hỏi: nút "Lưu tất cả (N)" ở lề phải hàng + Thẻ lật / + Thẻ trắc nghiệm, lưu một lần mọi thẻ đang hiện vào bộ thẻ (gộp một lần ghi). Thẻ còn thiếu câu hỏi, lựa chọn hoặc đáp án thì để lại và báo số thẻ. Dùng được cả khi app đang tạo các chương sau.'
      ]
    }
  },
  {
    version: '0.6.16',
    date: '2026-12-02',
    title: 'Nhận xét gắn ngay dưới từng lựa chọn',
    status: 'production',
    changes: {
      improved: [
        'Soạn bài, thẻ trắc nghiệm: mỗi lựa chọn có ô nhận xét nhỏ ngay bên dưới ("✗ là …"), đáp án đúng ghi ✓; sửa chữ lựa chọn, đổi đáp án đúng hay xáo thứ tự thì nhận xét đi theo. Ô Giải thích chỉ còn định nghĩa trong bài (câu tổ hợp vẫn giữ các dòng "(n) ✓/✗").'
      ],
      fixed: [
        'Nhận xét viết trong ngoặc kép cong “ ” (Claude hay dùng) trước đây không được nhận: không xếp đúng thứ tự và không hiện dưới lựa chọn ở Phòng học. Giờ nhận mọi kiểu ngoặc kép.'
      ]
    }
  },
  {
    version: '0.6.15',
    date: '2026-12-02',
    title: 'Soạn câu hỏi: duyệt trong lúc chờ, nhận xét đúng thứ tự',
    status: 'production',
    changes: {
      improved: [
        'Soạn bài, Bộ câu hỏi: trong lúc app đang tạo các chương sau, thẻ của chương đã xong sửa/Bỏ/Lưu/Tạo được ngay; đang gõ mà chương mới hiện ra thì con trỏ vẫn ở chỗ cũ.',
        'Các dòng nhận xét trong ô Giải thích xếp đúng thứ tự lựa chọn A B C D đang hiện (sau khi xáo).',
        'Prompt: câu hỏi nói thẳng vào kiến thức như câu tự nhiên trong đề thi (vd "Cơ là loại mô sinh học nào?"); phần định nghĩa chép tiêu đề không kèm dấu #. Phòng học cũng bỏ dấu # ở các thẻ đã soạn trước.'
      ]
    }
  },
  {
    version: '0.6.14',
    date: '2026-12-02',
    title: 'Bộ câu hỏi đếm theo thẻ thật trong bộ thẻ',
    status: 'production',
    changes: {
      improved: [
        'Soạn bài: số trên "Bộ câu hỏi (N)" là số thẻ đang có trong bộ thẻ của bài (theo bản đang mở: chính hoặc Local). Xoá thẻ ở Thư viện > Anki thì số giảm khi mở lại Bộ câu hỏi.',
        'Dòng bên trái chỉ mờ khi đoạn đó còn thẻ trong bộ thẻ; xoá hết thẻ của đoạn thì dòng hết mờ. File Obsidian "4. Bộ câu hỏi" vẫn ghi lại mỗi lần Lưu (kèm mã thẻ) như nhật ký. Câu lưu trước bản này không có mã thẻ nên không làm mờ dòng nào.'
      ]
    }
  },
  {
    version: '0.6.13',
    date: '2026-12-02',
    title: 'Câu hỏi 3 mức Nhận biết · Thông hiểu · Vận dụng, học mở dần theo lần học',
    status: 'production',
    changes: {
      added: [
        'Phòng học: ở đầu mỗi bài có 3 nút Nhận biết · Thông hiểu · Vận dụng để chọn mức câu hỏi muốn học; số Mới/Đang học/Đến hạn và phiên học chỉ tính các mức đang bật (thẻ không có nhãn luôn được học). Mặc định mở dần theo lần học: lần 1 chỉ Nhận biết; "Học lại từ đầu" sang lần 2 thêm Thông hiểu; lần 3 thêm Vận dụng. Lần học và mức tự chọn lưu theo tài khoản.',
        'Khi lật thẻ trắc nghiệm có nhãn nhỏ cho biết mức và cách đặt câu (vd "Nhận biết · Đảo chiều"). Ở Soạn bài, mỗi thẻ trắc nghiệm có chip nhãn cạnh chữ TRẮC NGHIỆM, bấm để đổi mức.'
      ],
      improved: [
        'Soạn bài, prompt tạo câu hỏi: mỗi ý (mục nhỏ nhất) được hỏi theo đủ các cách đặt câu của 3 mức — Nhận biết (hỏi thẳng, đảo chiều, liệt kê, so sánh, điền khuyết, con số, phân loại), Thông hiểu (nguyên nhân, cơ chế, hệ quả, so sánh cốt lõi, diễn đạt lại, tìm phát biểu chưa chính xác), Vận dụng (tình huống, lâm sàng, số liệu, dự đoán, kết hợp 2 khái niệm); cách nào nội dung không cho phép thì bỏ qua. Mỗi câu ghi nhãn ở dòng đầu ô Giải thích.',
        'Soạn bài, prompt tạo câu hỏi: mỗi mệnh đề (1), (2)… của câu tổ hợp là một câu trọn vẹn, nhắc lại chủ ngữ (vd "(1) Cơ tim chỉ có ở tim" thay vì "(1) Chỉ có ở tim").'
      ]
    }
  },
  {
    version: '0.6.12',
    date: '2026-12-02',
    title: 'Câu trắc nghiệm: nhận xét dưới từng lựa chọn, Giải thích là định nghĩa nguyên văn',
    status: 'production',
    changes: {
      improved: [
        'Phòng học, câu trắc nghiệm: khi hiện đáp án, dưới mỗi lựa chọn có ✓ (xanh) hoặc ✗ kèm lý do ngắn chữ mờ. Câu tổ hợp tự suy từ từng mệnh đề, chỉ nêu mệnh đề sai và mệnh đề đó thật ra là gì, vd lựa chọn "(1), (2), (4)" → "✗ (4) là định nghĩa đơn vị vận động". Khung Giải thích chỉ còn đoạn định nghĩa chép nguyên văn trong bài.',
        'Soạn bài, prompt tạo câu hỏi: câu hỏi đầy đủ, hỏi trực tiếp (vd "Cơ được định nghĩa gồm những ý nào sau đây?"); Giải thích gồm các dòng nhận xét "(1) ✓", "(4) ✗ lý do" và đoạn định nghĩa nguyên văn. Anh sửa nhận xét ngay trong ô Giải thích của thẻ.'
      ]
    }
  },
  {
    version: '0.6.11',
    date: '2026-12-01',
    title: 'Prompt tạo câu hỏi mới, chỉ còn câu hỏi',
    status: 'production',
    changes: {
      improved: [
        'Soạn bài, Bộ câu hỏi, khung Prompt: dưới ô "Yêu cầu" hiện thêm (chữ xám, chỉ để xem) dòng định dạng JSON mà app tự ghép vào cuối prompt, để anh thấy Claude được yêu cầu trả về đúng dạng nào.',
        'Prompt tạo câu hỏi viết lại theo kiểu chỉ dẫn (anh chốt): trắc nghiệm 4 lựa chọn, bao quát toàn bộ phần anh chọn, đi từ tổng quát đến chi tiết, tự sửa lỗi chính tả, câu hỏi và lựa chọn tự đứng được, phương án nhiễu là ý có thật trong bài, nội dung có từ 3 ý trở lên thì dùng câu trắc nghiệm dạng tổ hợp. Nút "Tạo" trên từng thẻ cũng theo tinh thần này. Máy nào đã lưu prompt riêng thì bấm "Về mặc định" để lấy bản mới.'
      ],
      added: [
        'Bộ câu hỏi: đang bôi đen một đoạn, một mục hay một chương mà bấm "+ Thẻ lật" hoặc "+ Thẻ trắc nghiệm" thì Claude soạn đúng loại thẻ đó từ nội dung vừa bôi đen (không bôi đen thì vẫn thêm thẻ trống như cũ).',
        'Bôi đen từ 2 chương trở lên (vd cả bài): app soạn lần lượt từng chương (I, II, III…), xong chương nào hiện câu chương đó ngay, dòng của chương đang soạn to lên; chương nào lỗi thì báo tên chương và vẫn chạy tiếp các chương sau.',
        'Bộ câu hỏi: sửa thẳng Chuẩn hoá / Dàn ý ở cột trái — bấm vào chữ là gõ, Enter thêm dòng mới. Có thay đổi thì nút "Lưu" hiện cạnh tab Dàn ý / Chuẩn hoá (⌘S cũng lưu); Lưu xong ghi vào file Obsidian, nút ẩn đi, Google Docs của bước cập nhật khi đóng hộp. Đóng hộp khi chưa Lưu thì app tự lưu.',
        'Giải thích của câu trắc nghiệm: dòng đầu "Khái niệm: …", sau đó mỗi lựa chọn một dòng giải thích vì sao đúng/chưa đúng. Ở Phòng học các dòng giải thích từng lựa chọn hiện chữ mờ.'
      ],
      removed: [
        'Claude không còn soạn gợi ý (hints) và hướng dẫn 6 mục (guide) khi tạo câu hỏi ở Soạn bài: chỉ còn câu hỏi, 4 lựa chọn, đáp án và Giải thích.'
      ]
    }
  },
  {
    version: '0.6.10',
    date: '2026-12-01',
    title: 'Bộ câu hỏi: dòng đang tạo nổi lên, anh tự chỉnh prompt',
    status: 'production',
    changes: {
      improved: [
        'Soạn bài, bước Bộ câu hỏi: dòng bên trái chỉ mờ khi câu hỏi của đoạn đó đã Lưu xong. Đoạn đang tạo hoặc vừa tạo mà anh còn đang xem (chưa Lưu hết) thì chữ to lên nhẹ, có nền vàng nhạt. Chữ bình thường là đoạn chưa tạo tới.'
      ],
      added: [
        'Bộ câu hỏi: nút "Prompt" ở lề phải hàng Dàn ý / Chuẩn hoá (ẩn, rê chuột vào hàng đó mới hiện). Bấm để tự sửa phần "Yêu cầu" khi Claude tạo câu hỏi, có Lưu, Về mặc định, Đóng; nhớ trên máy này. Thông tin bài, đoạn bôi đen và dạng kết quả app tự ghép nên sửa thế nào cũng không hỏng việc đọc câu hỏi.'
      ]
    }
  },
  {
    version: '0.6.9',
    date: '2026-11-30',
    title: 'Bộ câu hỏi: nút Tạo soạn lựa chọn theo câu hỏi anh ghi',
    status: 'production',
    changes: {
      added: [
        'Soạn bài, bước Bộ câu hỏi: mỗi thẻ có thêm nút "Tạo" (bên trái nút Bỏ). Anh tự ghi câu hỏi, ví dụ "Phức hợp vai gồm những xương nào?", bấm Tạo là Claude dựa vào Dàn ý và Chuẩn hoá của bài để soạn đủ 4 lựa chọn, đáp án đúng, giải thích và hướng dẫn. Câu hỏi và các lựa chọn anh đã ghi sẵn được giữ nguyên (lựa chọn đang chấm là đáp án đúng). Thẻ lật thì soạn mặt sau theo mặt trước.'
      ]
    }
  },
  {
    version: '0.6.8',
    date: '2026-11-30',
    title: 'Soạn bài: Claude chỉ tạo trắc nghiệm, anh tự thêm thẻ',
    status: 'production',
    changes: {
      improved: [
        'Soạn bài, bước Bộ câu hỏi: nút "Tạo câu hỏi" giờ chỉ tạo câu trắc nghiệm 4 lựa chọn (vẫn đủ phủ các ý, có câu dạng tổ hợp), không tạo thẻ lật nữa.'
      ],
      added: [
        'Bộ câu hỏi: hai nút "+ Thẻ lật" và "+ Thẻ trắc nghiệm" trên cùng cột câu hỏi. Bấm là thêm một thẻ trống ở đầu danh sách, con trỏ vào sẵn ô đầu tiên để anh tự soạn; chấm tròn chọn đáp án đúng; xong bấm Lưu như các câu khác (file "4. Bộ câu hỏi" ghi vào mục "Tự soạn").'
      ]
    }
  },
  {
    version: '0.6.7',
    date: '2026-11-30',
    title: 'Đề xuất sửa thẻ: bấm Đồng ý mượt hơn',
    status: 'production',
    changes: {
      fixed: [
        'Đề xuất sửa thẻ: bấm Đồng ý / Từ chối thì đề xuất thu gọn và biến mất ngay, không còn đứng chờ Firebase rồi cả trang giật; việc lưu chạy nền, duyệt liền tay nhiều cái vẫn lần lượt lưu đủ. Lỗi thì đề xuất hiện lại kèm thông báo.',
        'Phòng học vẽ lại trang không còn làm ảnh trong thẻ chớp tải lại (ảnh đã tải được nhớ trong phiên).'
      ]
    }
  },
  {
    version: '0.6.6',
    date: '2026-11-29',
    title: 'Sửa thẻ: dán ảnh vào Câu hỏi và Giải thích',
    status: 'production',
    changes: {
      added: [
        'Sửa thẻ (Phòng học và trình soạn bộ thẻ): đặt con trỏ vào ô Câu hỏi hoặc Giải thích rồi bấm ⌘V / Ctrl+V để dán ảnh (ảnh chụp màn hình, ảnh chép từ web, file ảnh). Ảnh tự nén nhẹ rồi lưu; dán ảnh khác thì thay ảnh cũ, có nút "Bỏ ảnh". Thẻ lật: dán vào Mặt trước / Mặt sau. Ô Giải thích nhận tối đa 2 ảnh (dán ảnh thứ 3 thì thay ảnh thứ 2).',
        'Member cũng dán ảnh được: ảnh đi cùng bản sửa riêng, gửi Admin/Mod duyệt. Ở mục Đề xuất sửa thẻ, Admin/Mod thấy ảnh cũ và ảnh mới cạnh nhau rồi mới Đồng ý.',
        'Khi học, ảnh của phần Giải thích hiện trong khung giải thích sau khi xem đáp án.'
      ],
      fixed: [
        'Dán ảnh trên app Mac / Safari trước đây có lúc không nhận; chép chữ từ Word / Docs không còn bị biến thành ảnh.'
      ]
    }
  },
  {
    version: '0.6.5',
    date: '2026-11-28',
    title: 'Bộ câu hỏi: bấm Lưu mượt hơn',
    status: 'production',
    changes: {
      improved: [
        'Bấm Lưu thì câu hỏi rời danh sách ngay, việc lưu vào Phòng học chạy ngầm; anh soạn tiếp câu khác không phải chờ. Lưu lỗi thì câu quay lại danh sách kèm báo lỗi.',
        'Google Docs của bước Bộ câu hỏi chỉ cập nhật một lần khi đóng hộp Soạn bài (trước đây mỗi lần Lưu là cập nhật Docs nên chậm).'
      ]
    },
  },
  {
    version: '0.6.4',
    date: '2026-11-28',
    title: 'Soạn bài: phần đầu gọn, ô nội dung rộng hơn',
    status: 'production',
    changes: {
      improved: [
        'Tiêu đề hộp Soạn bài gọn một hàng: Soạn bài • học phần • giảng viên • tên bài.',
        'Bỏ dòng đường dẫn Obsidian, hai icon dưới tiêu đề và dòng thông báo sau khi chạy xong (chỉ hiện khi đang chạy).',
        'Thanh bước bằng chữ: Nội dung → Chuẩn hoá → Dàn ý → Bộ câu hỏi, thời gian chạy ghi nhỏ bên dưới. Nút Obsidian · Docs của bước đang xem nằm đầu thanh công cụ.',
        'Hộp Soạn bài rộng và cao hơn, ô nội dung dài ra để đọc dễ.',
        'Hàng trên chia 3 cụm: "Soạn bài: tên bài" · Nội dung → Chuẩn hoá → Dàn ý → Bộ câu hỏi (số câu) · các nút (Obsidian, Docs, Slide, tên model bấm để đổi, Cập nhật từ Obsidian, Soạn bài, đóng). Cửa sổ hẹp thì cả cụm xuống hàng. Rê chuột vào tên bài hay tên bước thì chữ to dần như Dock của Mac, không đè lên phần bên cạnh.',
        'Bộ câu hỏi: bỏ dòng giải thích phía trên để có thêm chỗ soạn; kéo thanh giữa để chỉnh độ rộng bên nguồn và bên soạn câu hỏi (nhớ trên máy); hai bên cuộn riêng, cuộn bên câu hỏi thì bên nguồn đứng yên.',
        'Bộ câu hỏi gọn hơn: bôi đen một đoạn bên nguồn là nút "Tạo câu hỏi" hiện ngay dưới đoạn đó, bấm là tạo (đang tạo thì hiện đồng hồ cạnh nút); bỏ bước "Chọn đoạn". Bên phải chỉ còn các câu hỏi, mỗi câu một khung, thẻ lật trên, trắc nghiệm dưới.',
        'Câu hỏi không dùng chữ đậm.',
        'Ô câu hỏi, lựa chọn, giải thích tự cao vừa đủ nội dung, không bị khuất chữ.',
        'Khung câu hỏi gọn: mỗi câu một hàng ngang, chỉ ghi Thẻ lật / Trắc nghiệm, bỏ nhãn Mặt trước, Mặt sau, Câu hỏi, Lựa chọn, Giải thích; đáp án đúng tô xanh. Chỉ còn nút "Tạo câu hỏi" (bấm thêm lần nữa thì thêm câu mới bên dưới), bỏ "Lưu tất cả" và "Bỏ đoạn"; bỏ hết câu thì đoạn tự đóng.',
        'Bộ câu hỏi: thẻ lật mỗi ý một thẻ, đủ hết các ý của phần bôi đen (không cố định số câu: Claude tự cân đối số thẻ lật và trắc nghiệm để phủ đủ nội dung); trắc nghiệm không dùng phương án nhiễu kiểu "Chỉ…", "không bao giờ…".',
        'Mỗi câu hỏi có 2 nút Bỏ · Lưu (lưu riêng từng câu vào Phòng học); nút cuối đoạn đổi thành "Lưu tất cả vào Phòng học". Bỏ khung Hướng dẫn soạn sẵn trong lúc sửa (vẫn lưu kèm câu hỏi).',
        'Bộ câu hỏi soạn theo cách học lý thuyết: thẻ lật mỗi thẻ đúng một ý (mặt trước ngắn, từ khoá in đậm ở mặt sau); trắc nghiệm không ghi "theo bài/slide/nguồn", ý chính có danh sách từ 3 ý thì thêm câu dạng tổ hợp (1)(2)(3)(4).',
        'Bộ câu hỏi: không bôi đen ý nào mà bấm "Tạo câu hỏi" thì Claude tự đọc cả đoạn, chọn ý lý thuyết quan trọng để hỏi.'
      ]
    },
  },
  {
    version: '0.6.3',
    date: '2026-11-28',
    title: 'Soạn bài: bước Bộ câu hỏi thay Flashcard',
    status: 'production',
    changes: {
      added: [
        'Bước 4 đổi thành "Bộ câu hỏi", trang chia 2. Bên trái là nguồn (chọn Dàn ý hoặc Chuẩn hoá): bôi đen cả đoạn rồi bấm "Chọn đoạn →", đoạn sang bên phải; đoạn đã đưa qua thì mờ nhẹ.',
        'Bên phải: bôi đen ý chính rồi bấm "Tạo câu hỏi", Claude soạn 2 thẻ lật + 2 trắc nghiệm 4 lựa chọn xoáy vào ý đó, kèm sẵn hướng dẫn. Sửa trực tiếp từng câu (chọn đáp án đúng bằng chấm tròn, bỏ câu không cần), bấm "Lưu vào Phòng học" để thêm vào bộ thẻ của bài.',
        'Câu đã lưu được ghi thêm vào file "4. Bộ câu hỏi" trong Obsidian và Google Docs của bước; đoạn đang soạn dở được nhớ trên máy.'
      ],
      improved: [
        'Nút "Soạn bài" chỉ chạy Nội dung → Chuẩn hoá → Dàn ý, không tự soạn cả bộ thẻ nữa. File "4. Flashcard" cũ giữ nguyên, khung sửa bộ thẻ vẫn đồng bộ được với nó.'
      ]
    },
  },
  {
    version: '0.6.2',
    date: '2026-11-26',
    title: 'App Mac: mở Slide trên máy không làm máy nặng',
    status: 'production',
    changes: {
      fixed: [
        'Bấm Slide: app hỏi Google Drive file nằm ở thư mục nào rồi tới thẳng đó, không lục cả thư mục Drive nữa (trước đây có lúc làm máy chạy 100% nhiều giờ).',
        'Nhớ chỗ file đã mở kể cả khi tắt app; file không có trên máy hoặc chưa đăng nhập Drive thì mở web ngay.'
      ]
    },
  },
  {
    version: '0.6.1',
    date: '2026-11-26',
    title: 'Tên bộ thẻ ở Phòng học đổi theo tên bài Thư viện',
    status: 'production',
    changes: {
      fixed: [
        'Admin đổi tên bài ở Thư viện thì bộ thẻ của bài đó ở Phòng học đổi tên theo (thẻ, tiến độ học giữ nguyên; bản cũ vẫn trong Lịch sử bộ thẻ).'
      ]
    },
  },
  {
    version: '0.6.0',
    date: '2026-11-26',
    title: 'Chương trình đào tạo: kéo thả thứ tự học phần',
    status: 'production',
    changes: {
      added: [
        'Nhấp giữ thẻ học phần rồi kéo tới chỗ muốn đặt (trong cùng học kỳ).',
        'Admin, Mod kéo: thứ tự chung cho mọi người. Member kéo: chỉ riêng mình, có nút "Về thứ tự chung".',
        'Cây Bộ thẻ ở Phòng học xếp học phần theo cùng thứ tự.'
      ]
    },
  },
  {
    version: '0.5.99',
    date: '2026-11-26',
    title: 'Thư viện: icon Obsidian mở Chuẩn hoá, icon Doc là Dàn ý',
    status: 'production',
    changes: {
      improved: [
        'Icon Obsidian trên hàng mỗi bài mở file "2. Chuẩn hoá" (chưa có thì mở bước mới nhất đã soạn).',
        'Soạn bài: Google Docs của bước Dàn ý (thay cho Chuẩn hoá) được gán vào icon Doc của bài; icon đang trỏ link khác thì hỏi trước khi thay.'
      ]
    },
  },
  {
    version: '0.5.98',
    date: '2026-11-26',
    title: 'Menu Tài khoản: dãy vai trò ngang, lịch Lịch sử, chữ Dữ liệu',
    status: 'production',
    changes: {
      improved: [
        'Admin: dưới tên "Thanh Hoàng" là dãy chữ ngang Admin · Mod · Member · User · Guest để chuyển nhanh; rê chuột chữ phóng nhẹ và đổi màu, vai đang ở chữ sáng đậm kèm chấm vàng.',
        'Lịch sử trong menu Tài khoản: từng ngày trong tháng xem bằng lịch tuần như Quản trị › Chi tiết (số mũ = Thời gian, số chân = Dữ liệu).',
        'Bỏ chữ "token" trên giao diện, thay bằng "Dữ liệu" như trang Quản trị.',
        'Phòng học (User): "Hôm nay còn 100/100 thẻ."; có lửa hoặc quà thì tách phần cộng thêm, vd "400 / 100 + 100🐝 + 200🦉". Dòng dưới: "Giữ lửa mỗi ngày để học được nhiều hơn hoặc lên Member để mở khóa toàn bộ tính năng (đang phát triển)", rê chuột vào Giữ lửa hiện "20 thẻ và 5 phút".'
      ]
    },
  },
  {
    version: '0.5.97',
    date: '2026-11-25',
    title: 'Soạn bài: hoạt ảnh chạy giữa các bước',
    status: 'production',
    changes: {
      improved: [
        'Bấm Soạn bài: bước đang chạy nhấp nháy, đường nối từ bước trước chạy sọc kèm chấm sáng đi sang bước đang chạy.',
        'Dưới mỗi bước có đồng hồ: đang chạy thì đếm giờ, xong thì ghi thời gian của lần chạy gần nhất (vd "Xong · 03:12").'
      ]
    },
  },
  {
    version: '0.5.96',
    date: '2026-11-25',
    title: 'Soạn bài: chuỗi 4 bước, soạn thẻ từng đợt',
    status: 'production',
    changes: {
      added: [
        'Soạn bài thành một chuỗi 4 bước: Nội dung → Chuẩn hoá → Dàn ý → Flashcard. Rê chuột vào bước nào thì hiện vòng chọn Obsidian · Docs.',
        'Nút "Soạn bài": chạy các bước còn thiếu cho tới khi có thẻ Anki để học (bước đã có thì bỏ qua). Nút Slide ngay cạnh để mở lại slide của bài.',
        'Mỗi bước tự lưu file vào Obsidian và một Google Docs riêng trong thư mục Docs của giảng viên (Docs của Chuẩn hoá vẫn gán vào icon Doc của bài).'
      ],
      improved: [
        'Chuẩn hoá chỉ gọi Claude một lần (file 1 → file 2); Dàn ý thành bước riêng, đọc bản đã chuẩn hoá.',
        'Flashcard soạn từng đợt 5 mục chính, mỗi đợt kèm thông tin bài (học kì, học phần, giảng viên, tên bài) và cả dàn ý; xong đợt nào lưu ngay đợt đó, lỗi thì soạn tiếp từ đợt hỏng. Soạn xong tự Add Anki (bài đã có thẻ thì hỏi trước).',
        'Mặc định model: Chuẩn hoá Opus 5.5, Dàn ý và Flashcard Sonnet 5.5.',
        'Tên file trong Obsidian theo thứ tự mới (1. Nội dung, 2. Chuẩn hoá, 3. Dàn ý, 4. Flashcard); bài cũ tự đổi tên khi mở Soạn bài.'
      ],
      fixed: [
        'Soạn thẻ bài dài báo "Không thấy danh sách thẻ trong kết quả" và mất trắng lượt chạy: nay kết quả lỗi được lưu ra file để xem, các đợt đã xong vẫn giữ.'
      ]
    },
  },
  {
    version: '0.5.95',
    date: '2026-11-25',
    title: 'Bỏ nút Ẩn thẻ',
    status: 'production',
    changes: {
      removed: [
        'Bỏ nút "Ẩn thẻ" (và phím ⌘⌫ ẩn thẻ của Mod) trong màn sửa bộ thẻ. Ẩn giờ chỉ dùng cho cả bộ thẻ ở Phòng học (bánh răng). Thẻ đã ẩn từ trước vẫn giữ nguyên, có nút "Hiện lại thẻ" để dùng lại.'
      ]
    },
  },
  {
    version: '0.5.94',
    date: '2026-11-25',
    title: 'Bộ thẻ: chỉnh Quan trọng, Tạm dừng',
    status: 'production',
    changes: {
      improved: [
        'Rê chuột vào dòng bộ thẻ: phóng nhẹ kiểu macOS, bỏ nền đậm.',
        'Rê vào tên bộ thẻ: chữ phóng nhẹ, bỏ gạch chân.',
        'Bánh răng nằm sát lề trái, chỉ hiện khi rê đúng chỗ của nó.',
        'Quan trọng: khung vàng thấp hơn để các bài kề nhau có khe nền, bỏ vạch vàng đậm bên trái.',
        'Tạm dừng: vẫn bấm vào xem và học như thường; chỉ không cộng số thẻ lên dòng trên và không ra khi học dòng trên.'
      ]
    },
  },
  {
    version: '0.5.93',
    date: '2026-11-25',
    title: 'Bộ thẻ: Quan trọng, Tạm dừng, Ẩn',
    status: 'production',
    changes: {
      added: [
        'Phòng học › Bộ thẻ (Admin): rê chuột vào một dòng thì hiện bánh răng ở lề trái, bấm mở 3 công tắc Quan trọng · Tạm dừng · Ẩn. Đặt ở dòng nào thì áp cho dòng đó và mọi mục bên trong, mọi người dùng theo.',
        'Quan trọng: nền vàng nhạt, vạch vàng bên trái và ngôi sao cạnh tên.',
        'Tạm dừng: dòng mờ, ba cột "–", không cộng lên dòng trên và không ra khi học.',
        'Ẩn: bộ thẻ chuyển xuống mục "Đã ẩn" cuối cây, không cộng lên dòng trên và không ra khi học dòng trên.'
      ]
    },
  },
  {
    version: '0.5.92',
    date: '2026-11-25',
    title: 'Quản trị: giờ:phút, xuống hàng từng mốc',
    status: 'production',
    changes: {
      improved: [
        'Quản trị › chi tiết tài khoản: Thời gian và Dữ liệu ghi mỗi mốc một dòng (Hôm nay: 03:18 / Tháng này / Tổng).',
        'Lịch Chi tiết ghi giờ học dạng 3:18; rê chuột vào ngày hiện "Thời gian … · Dữ liệu …" (bỏ chữ lượt đọc).'
      ]
    },
  },
  {
    version: '0.5.91',
    date: '2026-11-25',
    title: 'Quản trị: cột Thời gian và Dữ liệu',
    status: 'production',
    changes: {
      added: [
        'Quản trị: bảng tài khoản xếp cột Tài khoản · Vai trò · Quà · Thời gian · Dữ liệu. Thời gian = giờ ngồi học Phòng học, Dữ liệu = lượt đọc. Mặc định hiện hôm nay, bấm tiêu đề cột để chuyển Tháng này → Tổng → Hôm nay (và sắp theo cột đó).',
        'Mở một tài khoản: mục "Chi tiết" là lịch tháng xếp theo tuần như Phòng khách, mỗi ngày có số mũ là giờ học và số chân là lượt đọc. Phần thông tin có dòng Thời gian và Dữ liệu (Hôm nay · Tháng này · Tổng).'
      ],
      improved: [
        'Dòng tổng quan Quản trị ghi "Hôm nay: Thời gian … · Dữ liệu … / 50.000" (tổng cả app). Giờ học tự cập nhật, không cần bấm vào từng tài khoản.'
      ],
      removed: [
        'Bỏ mục gập "Thống kê chi tiết" và 3 cột lượt đọc Hôm nay / Tháng này / Tháng trước.'
      ]
    },
  },
  {
    version: '0.5.90',
    date: '2026-11-25',
    title: 'Biết đủ là hạnh phúc về lại cây Bộ thẻ',
    status: 'production',
    changes: {
      improved: [
        'Phòng học: học xong bấm "Biết đủ là hạnh phúc" thì về lại cây Bộ thẻ (không sang Thư viện nữa), các thư mục chứa bài vừa học tự mở ra, dòng bài đó được tô sáng và cuộn tới giữa màn hình.'
      ]
    },
  },
  {
    version: '0.5.89',
    date: '2026-11-25',
    title: 'Phím mũi tên trong Phòng học',
    status: 'production',
    changes: {
      added: [
        'Phòng học: phím → giống Space (hiện đáp án / Được), ↓ = Lại, ↑ = Dễ, ← quay lại thẻ vừa chấm để chấm lại (hoàn tác được nhiều lần liên tiếp).'
      ],
      improved: [
        'Nút Lại/Khó/Được/Dễ và nút Hiện đáp án không còn in số phím 1–4 và chữ Space; các phím này vẫn dùng được như cũ.',
        'Thanh đầu trang: nút Tài khoản ghi luôn loại tài khoản (Admin, Mod, Member, User, Guest). Trong menu, dưới tên là chức danh (ví dụ Ban cán sự); chưa có chức danh thì ghi loại tài khoản.'
      ]
    },
  },
  {
    version: '0.5.88',
    date: '2026-11-24',
    title: 'Thanh đầu trang trên điện thoại',
    status: 'production',
    changes: {
      fixed: [
        'Điện thoại: đốm lửa 🔥 không còn rớt xuống dòng dưới, nằm cùng hàng với 5 nút; emoji quà gắn gọn ở góc biểu tượng từng nút, chữ nút không bị chồng lên nhau trên máy nhỏ.'
      ]
    },
  },
  {
    version: '0.5.87',
    date: '2026-11-24',
    title: 'Năm mức quà, cột Quà trong Quản trị',
    status: 'production',
    changes: {
      improved: [
        'Quà có 5 mức theo thứ tự nút trên thanh đầu trang: 🐝 Chăm chỉ +100 (Phòng khách), 🦉 Cú đêm +200 (Thư viện), 📚 Mọt sách +300 (Phòng học, trước gọi là Chồng sách), 🎓 Học bá +400 (Tra cứu), 🥇 Quán quân +500 (Tài khoản). Emoji nằm sát góc chữ trên nút.',
        'Quản trị: thêm cột Quà với 5 icon mờ thẳng hàng cho mỗi User/Member. Bấm vào icon là tặng 1 ngày: icon sáng lên kèm số 1, bấm nữa đếm lên 2, 3… (số ngày còn lại tính cả hôm nay). Bấm vào tên vẫn mở phần cài đặt tài khoản.',
        'Quản trị: bỏ nút Chỉnh sửa; bấm thẳng vào Vai trò, Trạng thái hay Chức danh trong phần chi tiết để chọn giá trị mới (đổi vai trò, trạng thái vẫn hỏi xác nhận). Bỏ hẳn mục Quà trong phần chi tiết (tặng quà ngay ở cột Quà).',
        'Cột Quà có cục tẩy ở cuối hàng (chỉ hiện khi tài khoản đang có quà): bấm vào là thu hết quà của tài khoản đó.'
      ]
    },
  },
  {
    version: '0.5.86',
    date: '2026-11-24',
    title: 'Giữ lửa',
    status: 'production',
    changes: {
      added: [
        'Giữ lửa 🔥: ngày nào học hoặc ôn ít nhất 20 thẻ và ngồi học ít nhất 5 phút thì lửa +1, ngày không đạt thì lửa −1; về 0 là tắt. Mọi người bắt đầu từ 0 ngày 24/11/2026.',
        'User học được 100 + 20 × (lửa − 1) thẻ mỗi ngày (lửa 0 hoặc 1 là 100, lửa 2 là 120, lửa 30 là 680), không có trần.',
        'User và Member thấy 🔥 kèm số ngày ở chỗ số token cạnh nút Tài khoản; Mod và Admin vẫn thấy token. Token vẫn đếm để Admin xem ở Quản trị.',
        'Quà Admin tặng theo ngày trong Quản trị (bấm vào tài khoản › Quà): 🐝 Chăm chỉ +100 thẻ/ngày, 🦉 Cú đêm +200 thẻ/ngày, 📚 Chồng sách +300 thẻ/ngày; mỗi lần bấm nút quà tặng thêm 1 ngày (bấm 2 lần là hôm nay và mai), đang còn quà thì nối tiếp. Còn hạn thì 🐝 gắn ở góc nút Thư viện, 🦉 gắn ở góc nút Phòng học, 📚 gắn ở góc nút Tra cứu; bấm vào emoji thì hiện giá trị quà và hạn. Chỉ Admin tặng được (rules).'
      ]
    },
  },
  {
    version: '0.5.85',
    date: '2026-11-23',
    title: 'Ghi âm: vuốt 2 ngón',
    status: 'production',
    changes: {
      improved: [
        'Ghi âm bài giảng: vuốt 2 ngón xuống để vào màn hình đen, vuốt 2 ngón lên để mở lại (điện thoại và bàn di chuột Mac); máy tính có thêm phím ↓ / ↑. Màn hình khoá ghi "Vuốt 2 ngón lên để mở"; vuốt 2 ngón không bị tính nhầm thành bấm đôi.'
      ]
    },
  },
  {
    version: '0.5.84',
    date: '2026-11-23',
    title: 'Gọn trang Quản trị: Thống kê chi tiết',
    status: 'production',
    changes: {
      improved: [
        'Quản trị: bỏ tiêu đề lớn "Người dùng", chỉ giữ nhãn Quản trị.',
        'Bảng "Lượt đọc từng tài khoản" đổi thành "Thống kê chi tiết" và là danh sách tài khoản (bỏ khung danh sách + chi tiết cũ). Bấm tên một tài khoản để mở thông tin, giờ học và lượt đọc từng ngày ngay bên dưới.',
        'Bấm tiêu đề cột để sắp: Vai trò theo thứ tự Admin → Mod → Member → User; Hôm nay, Tháng này, Tháng trước từ cao xuống thấp.'
      ]
    },
  },
  {
    version: '0.5.83',
    date: '2026-11-23',
    title: 'Ghi âm bài giảng',
    status: 'production',
    changes: {
      added: [
        'Thư viện: bấm biểu tượng Audio (sóng tím) của từng bài để ghi âm bài giảng. Thanh cường độ âm chạy ngay để kiểm tra micro; hai đồng hồ song song (thời gian ghi và giờ thực tế); tự lưu vào máy mỗi 5 giây.',
        'Bấm đôi vào màn hình để đánh dấu đoạn quan trọng (rung nhẹ một nhịp); mỗi mốc nghe lại từ 2 phút trước lúc bấm. Chế độ màn hình đen giống màn hình khoá, vuốt lên để mở lại.',
        'Danh sách bản đã ghi trên máy: phát theo mốc, tải file âm thanh và danh sách mốc, xoá.'
      ]
    },
  },
  {
    version: '0.5.82',
    date: '2026-11-23',
    title: 'Gọn dòng Thông tin',
    status: 'production',
    changes: {
      improved: [
        'Tài khoản – Thông tin: tên bản theo dạng năm.ngày.tháng.lượt phát hành trong ngày (ví dụ 26.22.11.v02); hai dòng dưới gọn lại thành "Online" và "Lượt truy cập".'
      ]
    },
  },
  {
    version: '0.5.81',
    date: '2026-11-22',
    title: 'Đếm giờ ngồi học ở Phòng học',
    status: 'production',
    changes: {
      added: [
        'Phòng học đếm giờ ngồi học (mọi vai trò trừ Guest): chỉ đếm khi đang mở thẻ học và trang đang hiện; quá 2 phút không thao tác thì tạm dừng, quãng đó chỉ tính 1 phút; sang trang AI bằng nút AI thì tính tối đa 2 phút; thao tác lại thì đếm tiếp. Đồng hồ giờ học hôm nay ở phía dưới, lề trái.',
        'Quản lý người dùng: bấm vào một tài khoản thấy giờ học hôm nay và tháng này.'
      ],
      improved: [
        'Tài khoản – Lịch sử: cột Thời gian chỉ hiện giờ ngồi học (ngày chưa đếm để gạch); dòng tóm tắt hôm nay có thêm thời gian học. Dòng "Đã học … thẻ trong … hôm nay" ở Phòng học cũng tính theo giờ ngồi học.'
      ]
    },
  },
  {
    version: '0.5.80',
    date: '2026-11-22',
    title: 'Gỡ đồng hồ Pomodoro, chọn chức danh từ danh sách',
    status: 'production',
    changes: {
      improved: [
        'Quản lý người dùng – Chỉnh sửa: chức danh chọn từ danh sách (Giảng viên, Ban cán sự, Sinh viên, Cựu sinh viên). Chức danh chỉ là ghi chú để mọi người biết nhau, tách khỏi vai trò: đổi vai trò không đổi chức danh. Tài khoản mới mặc định là Sinh viên.'
      ],
      fixed: [
        'Quản lý người dùng: lưu được chức danh của tài khoản con (trước đây bấm Lưu bị báo lỗi). Vai trò và trạng thái của tài khoản con hiện nhưng khoá lại.'
      ],
      removed: [
        'Gỡ đồng hồ Pomodoro (đồng hồ cát) khỏi web; dữ liệu phiên học vẫn giữ.'
      ]
    },
  },
  {
    version: '0.5.79',
    date: '2026-11-22',
    title: 'Làm gọn trang Quản lý người dùng, đồng hồ cát nét mảnh',
    status: 'production',
    changes: {
      improved: [
        'Tài khoản – Thông tin: dưới dòng "My Home (ngày)" hiện hai dòng riêng "Đang online …" và "Tổng lượt truy cập …".',
        'Quản lý người dùng gọn hơn: 9 ô tổng quan và khung lượt đọc gộp thành một dòng (Chờ duyệt / Tạm đình chỉ chỉ hiện khi có); bảng lượt đọc từng tài khoản gập lại; bộ lọc chỉ còn Tìm kiếm và Vai trò.',
        'Chi tiết tài khoản chỉ còn Vai trò, Trạng thái, Chức danh (bỏ UID, Loại, khối Usage); khối Quyền theo phạm vi chỉ hiện khi có quyền, còn lại là nút "+ Cấp quyền".',
        'Chỉnh sửa tài khoản: chỉ còn Vai trò, Trạng thái, Chức danh; không bắt buộc ghi lý do; chỉ hỏi xác nhận khi đổi vai hoặc trạng thái.',
        'Đồng hồ cát Pomodoro vẽ lại nét mảnh, mượt cho hợp phong cách web: đế gỗ bo tròn, cột mảnh, bầu kính trong mờ viền mảnh, hạt cát nhỏ mềm (bỏ kiểu pixel); nhãn thời gian và nút đổi cỡ bo tròn.'
      ],
      removed: [
        'Bỏ nút "Khoá Gemini" trong menu Tài khoản và nút "Làm sẵn cho cả bộ" ở Phòng học: dịch và hướng dẫn đã được soạn sẵn kèm thẻ nên không còn cần khoá Gemini.'
      ]
    },
  },
  {
    version: '0.5.78',
    date: '2026-11-21',
    title: 'Rút gọn dòng Theo dõi lượt đọc, User học 200 thẻ/ngày',
    status: 'production',
    changes: {
      improved: [
        'Quản trị – Theo dõi lượt đọc: chỉ còn một dòng "Hôm nay toàn app … / 50.000 · Tháng này …"; bỏ câu chú thích ước tính, chữ "lượt miễn phí" và phần chi phí ước tính tháng này.',
        'Tài khoản User: hạn mức học thử Anki nâng từ 100 lên 200 thẻ mỗi ngày.'
      ]
    },
  },
  {
    version: '0.5.77',
    date: '2026-11-21',
    title: 'Phòng học: bỏ dòng nhãn ở Dịch và Hướng dẫn',
    status: 'production',
    changes: {
      removed: [
        'Phòng học: bỏ dòng "Bản dịch tiếng Việt · soạn sẵn" dưới bản dịch và tiêu đề "Hướng dẫn làm bài · có đáp án" trên khung hướng dẫn; nội dung dịch và hướng dẫn giữ nguyên. Thẻ dịch bằng Google cũng bỏ dòng ghi nguồn.'
      ]
    },
  },
  {
    version: '0.5.76',
    date: '2026-11-20',
    title: 'Đồng hồ cát báo lượt kế tiếp bằng màu cát',
    status: 'production',
    changes: {
      improved: [
        'Đồng hồ cát: màu mặc định đổi thành cát vàng khi học (25 phút), cát xanh lá khi nghỉ. Ai đang để màu mặc định cũ (trắng / vàng) sẽ tự sang màu mới; màu anh tự chọn trong cài đặt vẫn giữ.',
        'Hết giờ: đồng hồ báo 3 đợt (rung, nảy, viền sáng) theo màu lượt vừa xong, rồi cát đổi dần sang màu của lượt kế tiếp — học xong thành xanh (lần lật tới là nghỉ), nghỉ xong thành vàng (lần lật tới là học). Bấm lật sớm thì đổi màu ngay.'
      ]
    },
  },
  {
    version: '0.5.75',
    date: '2026-11-20',
    title: 'Thu gọn menu Tài khoản: Tài khoản · Lịch sử · Thông tin',
    status: 'production',
    changes: {
      added: [
        'Menu Tài khoản – Lịch sử: dòng "Hôm nay đã học x bộ thẻ, y thẻ và dùng z token"; bấm vào xem lịch sử tổng: cả năm, từng tháng, từng ngày trong tháng (bộ thẻ, thẻ, thời gian học, token). Số bộ thẻ bắt đầu đếm từ bản này (các ngày trước chỉ có số thẻ và thời gian).',
        'Menu Tài khoản – Thông tin: số người đang online (có thao tác trong 30 phút gần nhất) và số lượt truy cập (quay lại sau hơn 30 phút không hoạt động là lượt mới), tính cả Guest chưa đăng nhập, ngày ra mắt bản hiện tại và nội dung bản cập nhật mới nhất.'
      ],
      improved: [
        'Menu Tài khoản gọn lại: dưới tên chỉ ghi loại tài khoản (Admin, Member…), kèm 2 mục Lịch sử và Thông tin. Bấm vào tên: Admin chuyển Admin/Mod/Member/User/Guest, vai khác xem thông tin tài khoản; các nút Quản lý người dùng, Sao lưu, Khoá Gemini, Đóng góp tài liệu… cũng nằm ở đây.'
      ]
    },
  },
  {
    version: '0.5.74',
    date: '2026-11-19',
    title: 'Sửa khung đồng hồ cát mất trên điện thoại',
    status: 'production',
    changes: {
      fixed: [
        'Đồng hồ cát trên điện thoại: chuyển sang ứng dụng khác rồi quay lại thì mất khung gỗ, viền kính, chỉ còn đống cát. Do trình duyệt điện thoại xoá hình vẽ của trang khi ẩn, mà khung chỉ được vẽ một lần. Giờ mỗi khi trang hiện lại (kể cả quay lại bằng nút Back) đồng hồ vẽ lại cả khung lẫn cát.'
      ]
    },
  },
  {
    version: '0.5.73',
    date: '2026-11-19',
    title: 'Đếm số lần học xong bộ thẻ, đồng hồ cát báo hết giờ',
    status: 'production',
    changes: {
      added: [
        'Phòng học – màn "Chúc mừng!" hiện thêm dòng "Bạn đã hoàn thành bộ thẻ này x lần (yy thẻ)": mỗi lần học xong cả bộ (không còn thẻ chờ ôn lại) cộng 1 lần, cộng dồn qua các ngày; yy là số thẻ của bộ. Đếm riêng cho mục đang mở (một buổi, hay cả giảng viên/học phần). Lưu theo tài khoản nên web và app Mac thấy cùng một số. Guest không đếm.',
        'Đồng hồ cát – hết giờ: đồng hồ rung và nảy lên 3 nhịp rồi nghỉ một chút, lặp 3 lần thì dừng; mỗi lần như vậy viền cả trang sáng nhẹ lên theo màu cát rồi tắt. Bấm vào đồng hồ để lật là dừng ngay. Có công tắc "Rung và sáng viền khi hết giờ" trong cài đặt (mặc định bật). Máy bật giảm chuyển động thì chỉ sáng viền.'
      ],
      improved: [
        'Phòng học: nút Dịch và Hướng dẫn làm bài tự tắt khi sang câu hỏi mới (lật xem đáp án thì vẫn giữ); muốn xem ở câu mới thì bấm lại.',
        'Đồng hồ cát: khung gỗ, viền kính, vệt sáng vẽ bằng điểm ảnh to hơn cho rõ chất pixel, khớp với hạt cát; bóng đổ, nhãn số giây và nút đổi cỡ cũng đổi sang kiểu pixel (góc vuông, viền đậm, bóng cứng).'
      ],
      fixed: [
        'Đồng hồ cát: có lúc hết giờ mà không nghe chuông (sau khi tải lại trang, trình duyệt khoá âm thanh đến khi anh bấm vào trang). Giờ lần bấm/gõ đầu tiên ở bất kỳ đâu sẽ mở khoá và hẹn lại chuông cho đúng giờ; nếu đã hết giờ mà chưa reo được thì reo bù ngay khi mở khoá. Chuông không phụ thuộc công tắc tiếng cát.'
      ]
    },
  },
  {
    version: '0.5.72',
    date: '2026-11-18',
    title: 'Đồng hồ cát hạt thật, kiểu pixel',
    status: 'production',
    changes: {
      improved: [
        'Đồng hồ cát giờ là cát hạt thật, vẽ kiểu pixel đồng bộ (khung gỗ, kính và hạt cát cùng một lưới điểm ảnh): khoảng 8.400 hạt nhỏ rơi từng hạt qua cổ, vun thành đống hình nón ở bầu dưới, thỉnh thoảng sạt nhẹ; bầu trên rút ở giữa trước nên mặt cát lõm như phễu. Lật đồng hồ thì cát đổ sang và lắng lại tự nhiên. Số hạt đã chảy luôn khớp thời gian, hạt cuối qua cổ đúng lúc chuông reo.',
        'Cổ đồng hồ rộng hẹp theo thời gian giai đoạn (tính theo luật dòng chảy hạt Beverloo): học 25 phút là dòng cát mảnh, nghỉ 5 phút dòng dày hơn, 1 phút chảy ào.',
        'Màu cát: mặc định trắng ngà lúc học, vàng óng lúc nghỉ (nghỉ ngắn và nghỉ dài). Đổi được trong cài đặt (bấm đôi vào đồng hồ): 9 màu cho lúc học và lúc nghỉ, lưu theo tài khoản.',
        'Tiếng cát chảy: mỗi hạt chạm đống kêu "tách" rất nhỏ, nhiều hạt thành tiếng rào rào êm. Mặc định bật, nhỏ; bật/tắt và chỉnh âm lượng riêng trong cài đặt (tách khỏi âm lượng chuông).',
        'Cỡ đồng hồ mặc định to hơn (rộng 90px). Chỉ mô phỏng khi trang đang mở trước mắt; máy bật "giảm chuyển động" thì không có hạt bay, chỉ đổi lượng cát.'
      ]
    },
  },
  {
    version: '0.5.71',
    date: '2026-11-17',
    title: 'Đồng hồ cát Pomodoro, đảo lựa chọn trắc nghiệm',
    status: 'production',
    changes: {
      added: [
        'Đồng hồ cát Pomodoro nổi ở góc dưới bên trái mọi trang, mọi vai đều dùng được. Chỉ có đồng hồ, không chữ: cát chảy từ bầu trên xuống bầu dưới, bầu trên vơi bao nhiêu thì bầu dưới đầy bấy nhiêu, chảy hết thì chuông reo.',
        'Bấm 1 lần: bắt đầu / tạm dừng / tiếp tục. Hết giờ bấm 1 lần để lật đồng hồ sang giai đoạn sau (học → nghỉ ngắn, 3 lần nghỉ ngắn thì đến nghỉ dài). Mặc định 25 – 5 – nghỉ dài 15 phút.',
        'Bấm đôi: bảng cài đặt thời gian học, nghỉ ngắn, nghỉ dài, số lần nghỉ ngắn, 14 tiếng chuông có nghe thử, âm lượng, cỡ đồng hồ, chỗ Nhạc nền (sắp có), làm lại từ đầu, bỏ qua giai đoạn.',
        'Rê chuột vào nửa trên đồng hồ: hiện thời gian còn lại (phút:giây); nửa dưới: thời gian đã học (đã nghỉ). Đổi thời gian trong cài đặt thì áp dụng ngay cho giai đoạn đang chạy, giữ phần đã chạy.',
        '14 tiếng chuông: chuông đồng, chuông xoay, chuông gió, ding ding, bíp điện tử, chuông cửa, chuông xe đạp, hộp nhạc, marimba, đàn hạc, chim hót, chuông nhà thờ, gõ mõ, kẻng tam giác — đều có nút Nghe thử.',
        'Đè giữ và kéo để dời đồng hồ; kéo chấm tròn ở góc trên bên phải để đổi cỡ (lưu trên từng máy).',
        'Cài đặt và số phiên học lưu theo tài khoản. Đếm "phiên nghiêm túc": chạy đủ giờ học mà không rời màn hình học thẻ ở Phòng học quá 10 giây.'
      ],
      improved: [
        'Phòng học – câu trắc nghiệm: lần đầu gặp giữ thứ tự A–E như lúc soạn; gặp lại (học lại trong lượt hoặc ôn ngày sau) thì các lựa chọn tự đảo ngẫu nhiên mỗi lần, ví dụ BACD hay ADBC. Thẻ đã chọn "Giữ nguyên thứ tự" thì không đảo.'
      ]
    },
  },
  {
    version: '0.5.70',
    date: '2026-11-17',
    title: 'Dịch và hướng dẫn hiện ngay trên thẻ',
    status: 'production',
    changes: {
      improved: [
        'Phòng học › Dịch: bỏ cửa sổ phụ; bật nút Dịch thì câu hỏi hiện xen kẽ từng đoạn ngay trên thẻ (dòng gốc, ngay dưới là dòng dịch nhỏ, màu nhạt), mỗi lựa chọn hiện liền một dòng: bản gốc, bản dịch, gợi ý trong ngoặc. Bấm chọn đáp án như cũ.',
        'Phòng học › Hướng dẫn: bật nút Hướng dẫn thì khung hướng dẫn hiện ngay trong thẻ, bên dưới các lựa chọn.',
        'Hai nút là công tắc bật/tắt, giữ nguyên khi sang thẻ kế tiếp cho tới khi anh bấm tắt. Thẻ chưa có bản soạn sẵn vẫn dịch bằng Google, hiện cùng kiểu trên thẻ.'
      ],
      removed: ['Cửa sổ nổi Dịch/Hướng dẫn (kéo, thu nhỏ, đổi cỡ).']
    },
  },
  {
    version: '0.5.69',
    date: '2026-11-17',
    title: 'Bản dịch tách từng đoạn',
    status: 'production',
    changes: {
      improved: ['Phòng học › Dịch: câu được cắt ở mỗi dấu chấm, dấu phẩy; khối "Bản gốc" ở trên, khối "Bản dịch" ở dưới, mỗi đoạn nằm trọn một hàng (dài thì cuộn ngang) nên hàng gốc và hàng dịch tương ứng từng đoạn, dễ dò dấu câu và chỗ trống ___. Các lựa chọn xếp dọc: gốc, dịch, gợi ý.']
    },
  },
  {
    version: '0.5.68',
    date: '2026-11-17',
    title: 'Dịch và hướng dẫn làm sẵn cho từng thẻ',
    status: 'production',
    changes: {
      added: ['Phòng học › Dịch, Hướng dẫn: bản dịch, gợi ý sau từng lựa chọn và hướng dẫn làm bài được SOẠN SẴN một lần lúc soạn thẻ và lưu kèm thẻ. Người học (kể cả các bạn được chia sẻ) chỉ đọc bản đã lưu, không gọi AI, mở là có ngay. Sửa thẻ thì bản cũ không dùng nữa. Thẻ chưa có bản soạn sẵn: thẻ tiếng Anh vẫn dịch bằng Google như trước. Admin có thêm nút "Làm sẵn cho cả bộ" (Gemini) để làm bù cho thẻ chưa có.'],
      improved: ['Hướng dẫn làm bài chỉ còn một bản: dạy cách làm ra đáp án đúng, có nêu đáp án, lý do và bẫy của từng phương án sai; tự nhận dạng bài (ngữ pháp, từ vựng, điền khuyết, đọc hiểu, y khoa, liệt kê, tính toán) để dạy cho hợp. Gợi ý sau từng lựa chọn vẫn không nói phương án nào đúng.', 'Chỉ dịch thẻ tiếng Anh: thẻ có từ 20% số từ có dấu tiếng Việt trở lên được coi là thẻ tiếng Việt và bỏ phần dịch (trắc nghiệm vẫn có gợi ý sau từng lựa chọn). Thẻ lật từ vựng (mặt sau là nghĩa tiếng Việt) chưa lật thì chưa hiện bản dịch.', 'Gemini báo giới hạn thì nói rõ là giới hạn theo phút (chờ bao nhiêu giây) hay hết lượt trong ngày.']
    },
  },
  {
    version: '0.5.67',
    date: '2026-11-16',
    title: 'Nút Dịch không còn báo Load failed',
    status: 'production',
    changes: {
      fixed: ['Phòng học › Dịch: Google Dịch miễn phí chặn tạm khi gọi nhiều (app Mac chỉ báo "Load failed"). Giờ tự chuyển sang dịch dự phòng MyMemory (5.000 ký tự/ngày), nghỉ gọi Google 10 phút rồi thử lại; khung ghi rõ đang dùng dự phòng.'],
      improved: ['Phòng học › Dịch: báo lỗi rõ ràng (Google tạm chặn, MyMemory hết lượt, mở lại sau bao lâu) và có nút Thử lại; bản dịch đã có được nhớ lại nên mở lại thẻ không gọi Google nữa; không còn gọi dồn nhiều lần cùng lúc.']
    },
  },
  {
    version: '0.5.66',
    date: '2026-11-16',
    title: 'Copy, Dịch, Đọc ở Phòng học',
    status: 'production',
    changes: {
      added: ['Phòng học: ba nút Copy, Dịch, Đọc đứng trước dãy logo AI, mọi vai dùng được, không tính lượt. Copy chép câu hỏi + các lựa chọn (đã lật thì kèm đáp án đúng) hoặc mặt trước + mặt sau của thẻ lật. Dịch (mọi vai) mở khung nổi có bản dịch giữ đúng bố cục thẻ (thẻ tiếng Anh sang tiếng Việt và ngược lại), từng câu gốc đặt ngay trên câu dịch, chỗ trống ___ giữ nguyên; Member, Mod, Admin có thêm gợi ý ngắn sau mỗi lựa chọn trắc nghiệm, vd "are trying → đang cố gắng (Thì: hiện tại tiếp diễn)", không nêu đúng sai. Hướng dẫn (Member, Mod, Admin) cho Gemini dạy cách làm câu từ đầu, chưa lật thẻ thì không nêu đáp án; dùng khoá Gemini riêng của từng tài khoản, thêm ở Tài khoản › Khoá Gemini (khoá cất ở máy chủ, chỉ hiện 4 ký tự cuối). Bật cả hai thì cùng một khung; khung kéo đi được, đổi cỡ, thu nhỏ, mặc định đứng bên phải để không che thẻ gốc. Đọc đọc to phần đang bôi đen bằng giọng Google (tự chọn giọng Việt hoặc Anh), không bôi đen thì đọc câu hỏi và các lựa chọn; bấm lại để dừng.'],
      improved: ['Phòng học: bôi đen được chữ trong ô lựa chọn trắc nghiệm mà không bị tính là chọn đáp án.'],
      fixed: ['Nút hỏi AI: chỗ trống "___" trong câu hỏi không còn bị rút thành "_".']
    },
  },
  {
    version: '0.5.65',
    date: '2026-11-12',
    title: 'Chuyển bộ thẻ sang bài khác',
    status: 'production',
    changes: {
      added: ['Khung soạn bộ thẻ (Admin): nút "Chuyển sang bài…" đưa bộ thẻ sang bài khác trong cùng buổi; bài đích đã có bộ thẻ thì hai bộ đổi chỗ. Tiến độ học và thẻ tự sửa của mọi người đi theo bộ thẻ. Dùng khi chèn bài mới hoặc đổi thứ tự bài làm bộ thẻ bị lệch dòng.'],
      fixed: ['Phòng học: các bộ thẻ cùng một buổi xếp đúng thứ tự bài (bài 1, 2, 3, 4…) thay vì lộn xộn.'],
      improved: ['Phòng học: giảng viên chỉ có một buổi chia nhiều bài (ví dụ thầy Phương — Practice Test 1–4) thì chỉ ghi tên bài, không ghi "Buổi 1." phía trước.']
    },
  },
  {
    version: '0.5.64',
    date: '2026-11-12',
    title: 'Bỏ bản Dev',
    status: 'production',
    changes: {
      removed: ['Bỏ bản Dev (my-home-by-thanh-hoang-dev.web.app): giờ chỉ còn Local trên máy và web chính thức. Nút "Lấy lịch HIU" luôn gửi về web chính thức.']
    },
  },
  {
    version: '0.5.63',
    date: '2026-11-12',
    title: 'Kho Obsidian ở chỗ mới',
    status: 'production',
    changes: {
      improved: ['App Mac: kho Obsidian mặc định chuyển sang thư mục "Data myhome" trên Google Drive (trước là Code/drive-data).']
    },
  },
  {
    version: '0.5.62',
    date: '2026-11-11',
    title: 'Mod không xoá đề xuất tag',
    status: 'production',
    changes: {
      improved: ['Thư viện: mỗi đề xuất đổi tag buổi học lưu riêng; Mod chỉ thêm hoặc sửa đề xuất của mình, không xoá được. Chỉ Admin duyệt hoặc từ chối.']
    },
  },
  {
    version: '0.5.61',
    date: '2026-11-11',
    title: 'Đặt lại quyền Guest, User, Mod',
    status: 'production',
    changes: {
      added: ['Phòng khách: Mod có Lịch học cá nhân như Member.', 'Phòng học: bắt đầu học thì báo hạn mức (Guest 10 câu đầu mỗi bài, User 100 thẻ mỗi ngày).'],
      improved: [
        'Thư viện: User chỉ mở Slide (và học Anki); Photo, Drive giảng viên, Audio, Doc báo "chỉ dành cho Member". Bỏ giới hạn 10 link.',
        'Guest học thử 10 câu đầu mỗi bài (trước là 300).',
        'Tra cứu: Guest thấy danh sách kết quả nhưng không mở được; User mở 10 kết quả mỗi ngày; Member trở lên không giới hạn.',
        'Nút hỏi AI: Guest bấm thì báo hạn chế; User hỏi 10 lần mỗi ngày.'
      ],
      removed: ['Mod không tạo và không chuyển sang tài khoản con nữa; chỉ Admin tạo tài khoản con và nâng vai.', 'Mod không đưa bộ thẻ đã đăng về Nháp được (chỉ Admin).']
    },
  },
  {
    version: '0.5.60',
    date: '2026-11-11',
    title: 'Nút AI không mở trùng',
    status: 'production',
    changes: {
      fixed: ['Phòng học: một lần bấm nút AI chỉ mở một trang (bấm trùng trong 4 giây bị bỏ qua; tiện ích MyHome báo lỗi thì chỉ copy nội dung, web không tự mở thêm tab).']
    },
  },
  {
    version: '0.5.59',
    date: '2026-11-11',
    title: 'Hỏi AI chỉ mở một tab',
    status: 'production',
    changes: {
      fixed: ['Web có tiện ích MyHome: bấm nút AI chỉ mở một tab (trước đây tiện ích trả lời chậm thì web mở thêm một tab nữa).']
    },
  },
  {
    version: '0.5.58',
    date: '2026-11-11',
    title: 'Guest học thử 300 câu mỗi bài',
    status: 'production',
    changes: {
      improved: ['Phòng học: Guest học thử được 300 câu đầu mỗi bài (trước là 10 câu).']
    },
  },
  {
    version: '0.5.57',
    date: '2026-11-11',
    title: 'Trắc nghiệm 4 lựa chọn, Space hiện đáp án',
    status: 'production',
    changes: {
      improved: ['Thẻ trắc nghiệm có thể chỉ có 4 lựa chọn A–D (để trống ô E): khi học, xem thẻ, hỏi AI và xuất Obsidian đều không hiện ô trống.', 'Phòng học: thẻ trắc nghiệm bỏ chữ A–E trước lựa chọn; bấm Space (hoặc nút Hiện đáp án đúng) là tô xanh đáp án đúng, không cần chọn rồi tự bấm Lại/Khó/Được/Dễ. Vẫn bấm chọn một lựa chọn được nếu muốn.']
    },
  },
  {
    version: '0.5.56',
    date: '2026-11-10',
    title: 'Hỏi AI ngay ở thẻ học',
    status: 'production',
    changes: {
      added: ['Phòng học: dãy nút logo Gemini, Claude, Perplexity, DeepSeek, ChatGPT, Grok dưới thẻ (mọi vai, trừ thẻ che ảnh). Bấm là gửi câu hỏi + đáp án kèm lời dặn giải thích dễ hiểu, đáp án đúng ở đầu. App Mac mở trong một cửa sổ Chrome riêng, mỗi lần một tab mới, tự dán và Enter; web có tiện ích Chrome “MyHome” thì cũng y như app; chưa cài thì mở tab mới, trang nào không nhận link thì copy sẵn để dán.', 'Tiện ích Chrome “MyHome” (thư mục chrome-extension): tự gửi câu hỏi cho AI, bấm biểu tượng H mở menu Cập nhật TKB (lấy lịch HIU thay nút dấu trang) / Sửa Prompt (web và app Mac đều lấy prompt hỏi AI từ tiện ích) / Thông tin.'],
      improved: ['Nút Lại/Khó/Được/Dễ gọn và cân hơn: bỏ dòng thời gian dưới nút; rê chuột hiện "Ôn lại sau …" nhanh gấp đôi.']
    },
  },
  {
    version: '0.5.55',
    date: '2026-11-09',
    title: 'Soạn thẻ theo skill, câu hỏi rõ ràng',
    status: 'production',
    changes: {
      added: ['Soạn bài chặng 3: soạn thẻ theo skill "soan-the-anki" trong kho Obsidian (_Skill/soan-the-anki/SKILL.md), anh sửa quy tắc ngay trong Obsidian; kho thiếu skill thì app dùng quy tắc có sẵn.'],
      improved: ['Thẻ không còn câu chung chung "X là gì?": câu hỏi nêu khung các ý cần nhớ (vd "Hệ thần kinh: cấu tạo từ gì, sắp xếp ra sao, vai trò?").']
    },
  },
  {
    version: '0.5.54',
    date: '2026-11-09',
    title: 'Dàn ý: chỉ link ý lớn',
    status: 'production',
    changes: {
      improved: ['Soạn bài: file "4. Dàn ý & tổng kết" chỉ còn link ở ý lớn (mục I, II…); các ý con vẫn in đậm kèm tóm tắt nhưng không link, đỡ rối.']
    },
  },
  {
    version: '0.5.53',
    date: '2026-11-09',
    title: 'Soạn bài: file Dàn ý & tổng kết',
    status: 'production',
    changes: {
      added: ['Soạn bài: bấm "Chuẩn hoá" giờ ra 2 file: "2. Chuẩn hoá md" (các mục xếp theo dàn ý) và "4. Dàn ý & tổng kết" (dàn ý đều 3 tầng, mỗi mục là link nhảy tới đúng tiêu đề bên file chuẩn hoá, trả lời mục tiêu học tập, ghi nhớ nhanh). App tự đối chiếu link với tiêu đề thật, sửa link sai. Chặng 4 có nút "Tạo lại dàn ý".'],
      improved: ['Soạn bài chặng 3: Claude đọc file dàn ý trước (khung, thứ tự từ tổng quát đến chi tiết) rồi mới đọc bản chuẩn hoá để soạn thẻ.']
    },
  },
  {
    version: '0.5.52',
    date: '2026-11-08',
    title: 'Google Docs hiển thị giống Obsidian',
    status: 'production',
    changes: {
      improved: ['Soạn bài: bản chuẩn hoá gửi lên Google Docs dưới dạng HTML nên Docs hiển thị giống Obsidian: các mục lớn (##) cách nhau 4 dòng trống như md, nội dung liền mạch, mỗi dòng đầu bài một dòng riêng, không còn khoảng trống lớn, bảng có khung, (Slide N) chữ nhỏ, nghiêng, xám cạnh tiêu đề.']
    },
  },
  {
    version: '0.5.51',
    date: '2026-11-08',
    title: 'Nút Add Docs, icon Obsidian mở đúng bài',
    status: 'production',
    changes: {
      added: ['Soạn bài: nút "Add Docs" lưu bản chuẩn hoá thành Google Docs và gán link vào icon Doc của bài.'],
      fixed: ['Thư viện (app Mac): icon Obsidian trên hàng mỗi bài mở file Soạn bài của đúng bài đó (chặng xa nhất đã có), không mở ghi chú chung của buổi nữa.']
    },
  },
  {
    version: '0.5.50',
    date: '2026-11-08',
    title: 'Add Anki, đồng bộ Obsidian, Docs gắn vào icon Doc',
    status: 'production',
    changes: {
      added: [
        'Soạn bài chặng 3: nút "Add Anki" bên phải "Tạo thẻ" nạp thẻ trong file "3. Md → Anki" vào bộ thẻ của bài (thay cả bộ, bộ cũ vào Lịch sử). "Tạo thẻ" giờ là cho Claude soạn (lại) thẻ vào file Obsidian, có nút Mode chọn model.',
        'Khung sửa bộ thẻ (Admin, app Mac): nút "Đồng bộ Obsidian" chọn chiều "Lấy từ Obsidian → Anki" hoặc "Đẩy từ Anki → Obsidian" với file "3. Md → Anki" của bài.'
      ],
      improved: ['Soạn bài: bấm "Cập nhật từ Obsidian" ở chặng nào cũng lưu bản chuẩn hoá thành Google Docs và gán link vào icon Doc của bài trong Thư viện (icon đang trỏ Docs khác thì hỏi trước khi thay).']
    },
  },
  {
    version: '0.5.49',
    date: '2026-11-07',
    title: 'Soạn bài ghi số slide cạnh tiêu đề',
    status: 'production',
    changes: {
      improved: ['Soạn bài chặng 1: DataLab chia trang trở lại, mỗi slide mở đầu bằng dòng "[Slide N]" trong file "1. File → md". Chặng 2 Chuẩn hoá dựa vào đó ghi (Slide N) nhỏ, xám cạnh tiêu đề mỗi mục con để anh kiểm lại.']
    },
  },
  {
    version: '0.5.48',
    date: '2026-11-07',
    title: 'Hộp xác nhận chạy được trong app Mac',
    status: 'production',
    changes: {
      fixed: ['App Mac: hộp hỏi xác nhận (Chạy DataLab lại, Tạo thẻ, Xoá key, đóng khi đang chạy, các nút trong khung sửa thẻ, Học lại từ đầu) trước đây không hiện nên nút im lặng dừng ("Xong sau 00:00"). Nay hộp hỏi vẽ ngay trong app, có nút Huỷ và nút đồng ý; Enter để đồng ý, Esc để huỷ.']
    },
  },
  {
    version: '0.5.47',
    date: '2026-11-07',
    title: 'Bỏ chú thích hình trong bản DataLab',
    status: 'production',
    changes: {
      fixed: ['Soạn bài chặng 1 (File → md): bỏ các đoạn tiếng Anh DataLab tự mô tả hình ("This diagram illustrates…", danh sách nhãn trong hình). App gửi thêm yêu cầu đánh dấu chú thích, không dùng bản cũ trong bộ nhớ đệm, và tự lọc những đoạn mô tả còn sót.']
    },
  },
  {
    version: '0.5.46',
    date: '2026-11-07',
    title: 'App Mac mở Slide ngay trên máy',
    status: 'production',
    changes: {
      improved: ['App Mac: bấm icon Slide (và nút Mở Slide trong Soạn bài) thì mở file slide đã đồng bộ từ Google Drive trên máy bằng Preview. Không tìm thấy trên máy (file chia sẻ, Google Slides gốc…) mới mở link web. Không cần gán lại link.']
    },
  },
  {
    version: '0.5.45',
    date: '2026-11-06',
    title: 'Đồng hồ khi chạy Soạn bài',
    status: 'production',
    changes: {
      added: ['Soạn bài: khi Chạy DataLab, Chuẩn hoá, Soạn thẻ có đồng hồ đếm phút:giây chạy liên tục để biết app không treo; xong báo "Xong sau mm:ss".']
    },
  },
  {
    version: '0.5.44',
    date: '2026-11-06',
    title: 'Thư mục Soạn bài mang tên bài',
    status: 'production',
    changes: {
      improved: ['Thư mục soạn bài trong Obsidian mang tên bài theo MyHome (vd "B1 – LT1 (5 tiết) Cảm giác") thay cho "Soạn bài".'],
      removed: ['Bỏ file "Soạn bài.md" tự tạo khi bấm Soạn.']
    },
  },
  {
    version: '0.5.43',
    date: '2026-11-06',
    title: 'Ghi thời gian soạn',
    status: 'production',
    changes: {
      added: ['Chuẩn hoá xong, app ghi dòng "- Thời gian soạn: giờ:phút ngày.tháng.năm" ngay dưới dòng Giảng viên.']
    },
  },
  {
    version: '0.5.42',
    date: '2026-11-06',
    title: 'Chuẩn hoá chạy skill chuẩn hoá md',
    status: 'production',
    changes: {
      improved: ['Nút Chuẩn hoá chạy skill "chuẩn hoá md" (file _Skill/chuan-hoa-md/SKILL.md trong kho Obsidian, anh đọc và sửa được ngay trong Obsidian). Skill gọn: đọc hết, sửa chính tả, (Bổ sung: …), sắp từ tổng quan đến chi tiết; mục I/1/a.']
    },
  },
  {
    version: '0.5.41',
    date: '2026-11-06',
    title: 'Soạn bài: Mở Slide, Google Docs, thư mục Docs',
    status: 'production',
    changes: {
      added: [
        'Soạn bài: nút Mở Slide (bên trái Mở Obsidian) mở file slide đã gán.',
        'Chuẩn hoá xong thì lưu luôn thành Google Docs trong thư mục "Docs" của thư mục Drive giảng viên; ở chặng 2, bấm Cập nhật từ Obsidian thì Docs cũng được cập nhật. Lần đầu app mở trình duyệt xin quyền Google Drive.'
      ],
      improved: ['Kho Obsidian: thư mục từng buổi (ghi chú, Soạn bài) nằm trong "Docs" của giảng viên: …/Giảng viên/Docs/Buổi N - ngày/.']
    },
  },
  {
    version: '0.5.40',
    date: '2026-11-06',
    title: 'Chuẩn hoá md theo bài mẫu',
    status: 'production',
    changes: {
      improved: ['Soạn bài chặng 2 (Chuẩn hoá) viết lại thành bài học theo mục tiêu như bài mẫu B1 Cảm giác: đầu bài 2 dòng, ## I./### 1. kèm (Slide N) chữ nhỏ, bảng so sánh, dòng (Bổ sung: …)/(Cần kiểm tra: …)/(Hay thi: …), Câu hỏi lượng giá, Tóm tắt. Không còn chia "## Slide N".']
    },
  },
  {
    version: '0.5.39',
    date: '2026-11-06',
    title: 'Soạn bài lấy Obsidian làm bản chính',
    status: 'production',
    changes: {
      improved: [
        'Bấm Soạn chỉ mở cửa sổ Soạn bài, không tự mở Obsidian nữa.',
        'Soạn bài: kết quả chạy ghi thẳng vào Obsidian, sửa trong Obsidian, app chỉ hiển thị (không sửa trong app). Nút mới: Chạy DataLab, Mở Obsidian, Cập nhật từ Obsidian, Mode, Chuẩn hoá (chặng 1) / Soạn thẻ (chặng 2) / Tạo thẻ (chặng 3). Bấm tên từng chặng để xem nhanh nội dung.',
        'Chuẩn hoá và Soạn thẻ luôn đọc file chặng trước từ Obsidian, chạy xong hiện ở chặng kế. Tạo thẻ cũng lấy thẻ từ Obsidian.'
      ]
    },
  },
  {
    version: '0.5.38',
    date: '2026-11-06',
    title: 'Soạn bài chọn được model Claude',
    status: 'production',
    changes: {
      added: ['Soạn bài chặng 2 và 3: nút Mode chọn model Claude (Opus 5.5, Sonnet 5.5, Haiku 5.5), mặc định Sonnet 5.5, nhớ riêng từng chặng. Danh sách ghi rõ sức mạnh, tốc độ và việc phù hợp.'],
      improved: ['Soạn bài: các nút Chạy lại, Mở trong Obsidian, Duyệt lên ngay dưới hàng 3 chặng, nằm lề phải.']
    },
  },
  {
    version: '0.5.37',
    date: '2026-11-05',
    title: 'Soạn bài chặng 1 lấy nguyên văn DataLab',
    status: 'production',
    changes: {
      improved: ['Soạn bài chặng 1 (File → md) lấy nguyên văn bản DataLab, chỉ chèn 3 dòng tiêu đề, không qua Claude nên xong ngay và không tốn token. Việc sửa chính tả, chia theo slide dồn sang chặng 2 (Chuẩn hoá).']
    },
  },
  {
    version: '0.5.36',
    date: '2026-11-05',
    title: 'Tooltip gọn, nút Soạn tạo file Obsidian',
    status: 'production',
    changes: {
      improved: ['Dãy biểu tượng mỗi buổi: rê chuột chỉ hiện một chữ (Soạn, Slide, Photo, Audio, Obsidian, Doc, Anki).'],
      added: ['App Mac: bấm Soạn tạo file "Soạn bài.md" trong thư mục Soạn bài của buổi trong kho Obsidian (đã có thì chỉ mở, không ghi đè), rồi mở cửa sổ Soạn bài như cũ.']
    },
  },
  {
    version: '0.5.35',
    date: '2026-11-05',
    title: 'Sửa lỗi mở học phần (Admin)',
    status: 'production',
    changes: {
      fixed: ['Admin bấm vào học phần trong Thư viện không mở được danh sách giảng viên/buổi học (lỗi từ nút Soạn bài ở 0.5.30). Sửa xong thì biểu tượng Obsidian ở dãy icon từng bài (app Mac) hiện lại.'],
    },
  },
  {
    version: '0.5.34',
    date: '2026-11-05',
    title: 'Nhiều key DataLab, gọn mục Token',
    status: 'production',
    changes: {
      added: ['Key DataLab thêm được nhiều key (app Mac): key 1 hết lượt thì Soạn bài tự dùng key 2, 3…; xem 4 kí tự cuối, đổi thứ tự, xoá từng key.'],
      improved: ['Menu Tài khoản: "Lượt đọc Firebase" đổi tên thành Token, bỏ dòng ghi chú cộng 20%.'],
      removed: ['Bỏ dòng thông báo và mô tả về nhật ký kiểm toán (audit) đang chờ Cloud Functions ở trang Quản trị › Người dùng.'],
    },
  },
  {
    version: '0.5.33',
    date: '2026-11-05',
    title: 'Đếm ngược ngày thi trong Deadline',
    status: 'production',
    changes: {
      added: ['Mỗi mục Deadline có dòng đếm ngược "Còn N ngày" (Hôm nay / Ngày mai), đổi màu khi còn 7 ngày trở xuống. Tính tại máy, không tốn lượt đọc Firebase.'],
      improved: ['Ô ngày to hơn một chút, ba dòng chữ sát hơn cho cân với ô ngày.'],
    },
  },
  {
    version: '0.5.32',
    date: '2026-11-05',
    title: 'Tiết kiệm lượt đọc Firebase và đếm lượt đọc từng tài khoản',
    status: 'production',
    changes: {
      improved: ['Dữ liệu chỉ tải một lần khi mở app: chuyển trang, mở lại Quản trị hay bấm ⌘K không đọc lại Firebase. Phòng học (Admin/Mod) chỉ kiểm tra bản xem trước của bộ thẻ vừa đổi.'],
      added: ['Đếm lượt đọc Firebase (ước tính, cộng 20% chi phí phát sinh): số hôm nay cạnh nút Tài khoản, từng ngày trong tháng và tổng các tháng trước trong menu Tài khoản; trang Quản trị có mục Theo dõi lượt đọc của mọi tài khoản.'],
    },
  },
  {
    version: '0.5.31',
    date: '2026-11-04',
    title: 'Thư mục Obsidian bắt đầu từ thư mục gốc như Drive',
    status: 'production',
    changes: {
      improved: ['Ghi chú buổi học và Soạn bài nằm trong "Trần Thanh Hoàng. Hồng Bàng. K25-KP2 / Học kì IV / Học phần / Giảng viên / Buổi", đúng như Drive.'],
    },
  },
  {
    version: '0.5.30',
    date: '2026-11-04',
    title: 'Soạn bài: ít token hơn, thư mục Obsidian giống Drive, lưu đủ 3 chặng',
    status: 'production',
    changes: {
      improved: ['Soạn bài gọi Claude ở chế độ gọn (không công cụ, không plugin, lời nhắc hệ thống ngắn): phần nạp sẵn mỗi lần gọi giảm từ khoảng 44 nghìn xuống dưới 1 nghìn token. Bản md không còn bị bọc trong khung code.', 'Thư mục Obsidian đặt giống Drive: Học kì IV / Học phần / Giảng viên (có học hàm) / Buổi. Soạn bài lưu 3 file "1. File → md", "2. Chuẩn hoá md", "3. Md → Anki" trong thư mục "Soạn bài" của buổi; đổi tên bài vẫn mở lại được, đóng cửa sổ thì lưu lần cuối.', 'Cửa sổ Soạn bài có nút Obsidian (mở file bài này) và nút Drive (mở thư mục Drive của giảng viên). Chặng 3 đổi tên thành "Md → Anki".', 'Chặng 1 dùng đúng cấu hình DataLab anh chọn: hợp nhất nội dung giữa các trang, tắt chú thích hình, tắt trích xuất hình; chỉ lấy chữ trên slide cho gọn.'],
    },
  },
  {
    version: '0.5.29',
    date: '2026-11-04',
    title: 'App Mac mở được link Slide, Photo, Doc',
    status: 'production',
    changes: {
      fixed: ['Trong app Mac, bấm biểu tượng Slide, Photo, Doc, Drive… không mở gì. Giờ link mở bằng trình duyệt mặc định của máy.'],
    },
  },
  {
    version: '0.5.28',
    date: '2026-11-04',
    title: 'Bỏ bánh răng buổi học: bấm đôi để đổi tag, sửa tên bài; nút Obsidian vào dãy biểu tượng',
    status: 'production',
    changes: {
      improved: ['Bỏ nút bánh răng của buổi học. Bấm đôi vào tag (Lý thuyết, Thực hành…) để chọn tag khác; bấm đôi vào tên bài để sửa ngay tại chỗ, bấm ra ngoài là lưu. Cả hai lưu xong là đăng luôn.', 'Member luôn thấy tên bài Admin đã đặt; Member chỉ tự đặt tên cho bài Admin chưa đặt.', 'Nút Obsidian (trong app) chuyển vào dãy biểu tượng của bài, nằm bên trái Doc, có biểu tượng viên đá tím cùng kiểu với các nút khác.'],
    },
  },
  {
    version: '0.5.27',
    date: '2026-11-04',
    title: 'Sửa tên bài, đổi tag xong là đăng luôn',
    status: 'production',
    changes: {
      improved: ['Admin sửa tên bài giảng hoặc đổi tag bằng bánh răng của buổi học thì tự đăng luôn, Member thấy ngay, không phải bấm "Đăng lại bản mới".'],
    },
  },
  {
    version: '0.5.26',
    date: '2026-11-04',
    title: 'Thư viện ghi đủ giờ học',
    status: 'production',
    changes: {
      improved: ['Cạnh ngày mỗi buổi trong Thư viện ghi cả giờ bắt đầu và kết thúc kèm số tiết, ví dụ 7:30-12:00 (5t).'],
    },
  },
  {
    version: '0.5.25',
    date: '2026-11-03',
    title: 'Soạn bài: từ slide ra bài học chuẩn hoá và thẻ lật ngay trong app; giờ học kèm số tiết',
    status: 'production',
    changes: {
      added: ['Trong Thư viện, mỗi bài có thêm nút Soạn bài (cây đũa phép, bên trái Slide, chỉ Admin thấy). Trong app Mac, nút mở ba chặng: đọc file Slide đã gán thành md, chuẩn hoá md (ý sửa gạch dưới, ý mới ở dưới, bảng tra chéo, mục Cần lưu tâm để tick học thêm), rồi soạn thẻ lật và nạp thay cả bộ (bộ cũ vào Lịch sử). Mỗi chặng dừng cho anh xem và sửa; bản md lưu trong kho Obsidian cạnh ghi chú buổi. Trên web, nút báo chỉ sử dụng được ở app.', 'Chặng 1 đọc slide bằng DataLab (cả chữ và hình). Menu tài khoản trong app có mục Key DataLab để Admin dán key, key chỉ cất trên máy.', 'Tiêu đề Soạn bài theo cách anh ghi bài: tên học phần, tên giảng viên, "B3 – TH1 (5 tiết): Bụng".', 'Thư viện ghi giờ bắt đầu và số tiết cạnh ngày mỗi buổi (ví dụ 13h50 (4t)); lịch ngày ở Phòng khách ghi số tiết sau giờ học.'],
      improved: ['Lấy lịch HIU giờ lưu luôn số tiết thật ("Tiết: 1 - 5"). Lịch lấy trước đây chưa có thì ước theo giờ học.'],
    },
  },
  {
    version: '0.5.24',
    date: '2026-11-03',
    title: 'Admin sửa được link Drive của giảng viên; chuẩn bị chống giả mạo cho database',
    status: 'production',
    changes: {
      added: ['Trong Thư viện, nút Drive của giảng viên đã có link có thêm nút bút chì nhỏ (chỉ Admin thấy) để sửa, thay hoặc xóa link. Bấm vào biểu tượng Drive vẫn mở thư mục như cũ.', 'Khi trình duyệt không xác minh được (mạng hoặc tiện ích chặn reCAPTCHA), trang báo rõ và có nút Tải lại thay vì để trống.'],
      improved: ['Phần chống giả mạo (App Check) bật ngay lúc mở trang, trước khi đọc dữ liệu, để sắp tới database chỉ nhận yêu cầu từ web và app My Home.'],
    },
  },
  {
    version: '0.5.23',
    date: '2026-11-03',
    title: 'Tra cứu: xem trước ngay trong bảng tìm, không mất trang đang học',
    status: 'production',
    changes: {
      improved: ['Bấm kết quả Tra cứu (hoặc Enter) hiện nội dung ngay trong bảng tìm: thẻ đủ mặt trước, mặt sau và ảnh; trong app Mac, ghi chú/PDF hiện đoạn văn quanh chỗ khớp. Nút "Mở bộ thẻ" / "Mở trong Obsidian" khi cần rời trang.'],
      fixed: ['Mở kết quả Tra cứu làm mất thẻ đang học; Esc trong ô tìm đóng luôn cửa sổ bên dưới; phím tắt học thẻ chạy khi đang tìm. Giờ Esc lùi từ xem trước về danh sách rồi mới đóng, trang đang xem giữ nguyên.'],
    },
  },
  {
    version: '0.5.22',
    date: '2026-11-03',
    title: 'Bộ thẻ: khung theo lịch học, chỉ mở học kỳ đang học',
    status: 'production',
    changes: {
      added: ['Cây Bộ thẻ có sẵn khung Trường › Học kỳ › Học phần › Giảng viên cho mọi học kỳ đã học và đang học (theo ngày bắt đầu học kỳ trong lịch học), không chỉ HK IV; bộ thẻ từng buổi nằm dưới giảng viên như trước.'],
      improved: ['Mặc định học kỳ đang học mở, học kỳ đã học và các học phần đóng. Anh tự mở/đóng chỗ nào thì web nhớ chỗ đó; sang học kỳ mới cây tự mở đúng học kỳ đang học.'],
    },
  },
  {
    version: '0.5.21',
    date: '2026-11-02',
    title: 'Lịch học: 10 cấp màu, ngày nào có học cũng hiện màu',
    status: 'production',
    changes: {
      improved: ['Lịch học có 10 cấp màu theo số thẻ trong ngày, mỗi mốc gấp đôi: 1–9, 10–19, 20–39, 40–79, 80–159, 160–319, 320–639, 640–1279, 1280–2559 thẻ (xanh đậm dần) và từ 2560 thẻ (vàng), đặt tên theo chặng đời: Sơ sinh, Đầy tháng, Thôi nôi, Tiểu học, Trung học cơ sở, Trung học phổ thông, Đại học, Thạc sĩ, Tiến sĩ, Giáo sư. Có hàng chú thích Ít → Nhiều; rê chuột vào ô thấy ngày, tên mức và số thẻ.'],
      fixed: ['Ngày học dưới 50 thẻ trước đây vẫn xám như ngày không học; giờ học dù 1 thẻ cũng có màu.'],
    },
  },
  {
    version: '0.5.20',
    date: '2026-11-01',
    title: 'Tra cứu: tìm nhanh trong mọi bộ thẻ',
    status: 'production',
    changes: {
      added: [
        'Tab Tra cứu trên thanh đầu trang (phím tắt ⌘K / Ctrl+K): tìm trong mọi bộ thẻ bạn được xem, gõ không dấu cũng được, mất mạng vẫn tìm trong bộ đã tải.',
        'Bấm kết quả mở đúng thẻ trong Phòng học (Member trở lên) hoặc mở bộ thẻ đó.'
      ],
    },
  },
  {
    version: '0.5.19',
    date: '2026-10-29',
    title: 'Học thẻ: biết thẻ đang hiện là Mới, Đang học hay Đến hạn',
    status: 'production',
    changes: {
      improved: [
        'Ba số đầu màn học thẻ: số ứng với loại thẻ đang hiện được gạch chân cùng màu (xanh dương = Mới, đỏ = Đang học, xanh lá = Đến hạn).',
        'Rê chuột vào một số thì số đó phóng to nhẹ và hiện chữ Mới / Đang học / Đến hạn bên dưới.'
      ],
    },
  },
  {
    version: '0.5.18',
    date: '2026-10-26',
    title: 'Tổng quan bộ thẻ: không tràn khung, tìm nhanh',
    status: 'production',
    changes: {
      added: ['Tổng quan bộ thẻ có ô tìm kiếm ngay đầu danh sách (bấm phím / để tìm, Enter mở thẻ đầu tiên khớp, Esc xoá ô tìm).'],
      fixed: ['Bộ thẻ nhiều thẻ thì danh sách trong Tổng quan bị tràn ra ngoài khung; giờ danh sách cuộn bên trong khung.'],
    },
  },
  {
    version: '0.5.17',
    date: '2026-10-26',
    title: 'Cài đặt bộ thẻ: học lại từ đầu, xem tổng quan',
    status: 'production',
    changes: {
      added: [
        'Trang Bộ thẻ có nút cài đặt (bánh răng) ở góc phải: "Học lại từ đầu" xoá tiến độ của bộ thẻ, mọi thẻ trở về Mới (có hỏi lại trước khi xoá).',
        '"Xem tổng quan" (Member trở lên): danh sách toàn bộ thẻ của bộ, bấm từng thẻ để xem đủ câu hỏi và đáp án, có tìm kiếm. Chỉ xem, không sửa.'
      ],
      fixed: [
        'Đang học thẻ mà bấm "← Bộ thẻ" thì quay về trang Bộ thẻ (Mới/Đang học/Đến hạn, Học ngay), không nhảy thẳng ra Phòng học nữa. Nút ở trang Bộ thẻ đổi tên thành "← Phòng học".'
      ]
    }
  },
  {
    version: '0.5.16',
    date: '2026-10-25',
    title: 'Sửa thẻ lật dễ hơn: ô to, giữ thụt lề, in đậm/nghiêng',
    status: 'production',
    changes: {
      added: [
        'Ô sửa thẻ có nút In đậm, In nghiêng, Gạch chân, Gạch ngang, Tô sáng (phím tắt ⌘B, ⌘I, ⌘U, ⌘⇧X, ⌘⇧H). Bôi đen chữ rồi bấm; bấm lần nữa để bỏ. Khi học, thẻ hiện đúng định dạng.',
        'Bấm Tab trong ô sửa thẻ để thụt lề (Shift+Tab để bỏ), chọn nhiều dòng thì thụt cả khối.'
      ],
      improved: [
        'Sửa thẻ trong Phòng học: khung rộng hơn, ô Mặt trước/Mặt sau tự cao theo nội dung, không phải kéo góc.'
      ],
      fixed: [
        'Thẻ hiển thị giữ đúng khoảng trắng, thụt lề, xuống dòng như lúc gõ (trước đây các dòng thụt vào bị dồn hết về lề trái). Mặc định vẫn căn trái.'
      ]
    }
  },
  {
    version: '0.5.15',
    date: '2026-10-24',
    title: 'Danh sách buổi học gọn hơn',
    status: 'released',
    changes: {
      improved: [
        'Bỏ khung viền quanh từng bài giảng và ô tên bài, chỉ giữ một khung cho mỗi buổi học cho đỡ rối mắt. Ô tên bài chỉ hiện viền khi rê chuột hoặc đang gõ.'
      ]
    }
  },
  {
    version: '0.5.14',
    date: '2026-10-24',
    title: 'Buổi học có tag, mỗi bài giảng một hàng tài nguyên',
    status: 'released',
    changes: {
      added: [
        'Mỗi buổi học có tag ngay dưới số buổi: Lý thuyết, Thực hành, Trực tuyến, Kiểm tra, Thi, Tạm ngưng. Tag tự lấy theo lịch HIU; bản Admin sửa luôn được ưu tiên.',
        'Bánh răng riêng cho từng buổi, cạnh tag (chỉ Admin và Mod thấy): Admin sửa tên bài giảng và đổi tag của buổi đó; Mod đề xuất đổi tag, Admin Duyệt hoặc Từ chối ngay trong buổi.',
        'Một buổi học nhiều bài giảng: mỗi bài là một ô riêng có hàng Slide · Photo · Audio · Doc · Anki riêng. Đang sửa tên bài, bấm Enter ở ô cuối để mở ô bài mới. Link và bộ thẻ đã có vẫn nằm ở bài đầu tiên.',
        'Nút Đăng công khai / Ẩn khỏi công khai nằm ngay cạnh trạng thái danh sách, thay cho bánh răng chung.'
      ],
      improved: [
        'Danh sách buổi học hiện thành từng khối riêng cho dễ nhìn. Buổi Thi và Kiểm tra cũng gắn được tài liệu ôn tập.',
        'Buổi Tạm ngưng vẫn hiện nhưng không đánh số, để số buổi khớp với lịch học thật.',
        'Số buổi ở Phòng khách đếm cả buổi thi giống Thư viện, nên số buổi hai nơi khớp nhau.',
        'Trong cửa sổ giảng viên, bấm vào tài nguyên để sửa link rồi đóng (Hủy, ×, phím Esc hoặc bấm ra ngoài) thì quay lại đúng chỗ đang xem, không văng ra Thư viện.'
      ]
    }
  },
  {
    version: '0.5.13',
    date: '2026-10-22',
    title: 'Đăng kí là dùng ngay',
    status: 'released',
    changes: {
      improved: ['Đăng kí bằng Google là vào dùng ngay với tài khoản User, không phải chờ duyệt. Admin chỉ duyệt khi nâng User lên Member hoặc Mod.']
    }
  },
  {
    version: '0.5.12',
    date: '2026-10-22',
    title: 'Phân quyền Guest, User, Member và học thử',
    status: 'released',
    changes: {
      added: [
        'User mở thử được 10 link trong Thư viện (kể cả Audio, Doc), tính tổng cộng, và học thử 100 thẻ Anki mỗi ngày (sang ngày mới tính lại). Mở lại link hay học lại thẻ đã thử thì không tốn lượt.',
        'Phòng học hiện số thẻ học thử còn lại; hết lượt thì báo lên Member để dùng không giới hạn.'
      ],
      improved: [
        'Guest chỉ thấy biểu tượng tài nguyên trong Thư viện, bấm vào thì báo "Chức năng này chỉ hỗ trợ tài khoản User, Member".',
        'Guest thấy Phòng học và đủ số câu của từng bài, nhưng chỉ làm được 10 câu đầu mỗi bài; tới câu thứ 11 thì báo "Vui lòng đăng kí làm thành viên để mở rộng giới hạn sử dụng tài nguyên hệ thống." (chỉ tải bản xem trước, không tải cả bộ thẻ).',
        'Phòng học: ô lịch học chuyển xuống ngay dưới Bộ thẻ (màn hình lớn thì canh giữa), ô vuông bo tròn mềm hơn; rê chuột vào ô thì ô phóng nhẹ và hiện ngày cùng số thẻ đã học.',
        'Member, Mod, Admin dùng Thư viện và Phòng học không giới hạn như trước. Mod giữ nguyên quyền duyệt, thêm, sửa, ẩn thẻ.'
      ]
    }
  },
  {
    version: '0.5.11',
    date: '2026-10-22',
    title: 'Học hết thẻ mới, thanh đầu trang gọn hơn',
    status: 'released',
    changes: {
      improved: [
        'Bỏ giới hạn 20 thẻ mới mỗi ngày: số Mới hiện đủ mọi thẻ chưa học, bấm "Học ngay" là học hết thẻ mới cùng thẻ đến hạn.',
        'Phòng khách, Thư viện, Phòng học luôn nằm trên cùng (cả trên điện thoại), thêm tab Tài khoản chứa cài đặt tài khoản.'
      ],
      removed: [
        'Bỏ nút "Học thêm 20 thẻ mới" vì không còn cần.',
        'Bỏ logo, chữ My Home, loại tài khoản và nút tìm kiếm trên thanh đầu trang (ô tìm kiếm vẫn có trong Thư viện).'
      ]
    }
  },
  {
    version: '0.5.10',
    date: '2026-10-22',
    title: 'Nút Drive cùng hàng với giảng viên',
    status: 'released',
    changes: {
      improved: ['Nút Drive nằm cùng hàng với tên, số điện thoại, email giảng viên, kể cả trên điện thoại và màn hình hẹp (không còn xuống hàng riêng).']
    }
  },
  {
    version: '0.5.9',
    date: '2026-10-22',
    title: 'Thư viện gọn hơn, icon buổi học to hơn',
    status: 'released',
    changes: {
      removed: [
        'Đầu thẻ giảng viên trong Thư viện chỉ còn nút Drive (bỏ Audio, Docs, Anki và nút cài đặt bánh răng). Link Audio/Doc/Anki từng buổi vẫn ở bên dưới.',
        'Nút đánh giá thẻ "3" không còn ghi chữ "Space" (phím Space vẫn chọn "Được").'
      ],
      improved: [
        'Icon nhanh Slide/Photo/Audio/Doc/Anki của từng buổi học to gấp 1,5 lần.',
        'Trên điện thoại, các buổi học cách nhau rộng hơn, icon nằm hàng riêng dưới tên buổi.'
      ]
    }
  },
  {
    version: '0.5.8',
    date: '2026-10-22',
    title: 'Mở trang nhanh hơn',
    status: 'released',
    changes: {
      improved: [
        'Trang đầu nhẹ hơn: phần chống giả mạo (reCAPTCHA) chỉ tải khi Admin chuyển loại tài khoản; Thư viện, Phòng học, Quản trị, Sao lưu chỉ tải khi mở lần đầu.',
        'Dữ liệu đã xem được lưu lại trong trình duyệt, lần mở sau hiện ngay rồi mới cập nhật.',
        'Font chữ và ảnh nền đăng nhập tải nhanh hơn (ảnh nền nhỏ hơn 4 lần, bản riêng cho điện thoại).',
        'Trình duyệt nhớ file của web lâu hơn, mở lại gần như tức thì; khi có bản mới vẫn nhận ngay.'
      ]
    }
  },
  {
    version: '0.5.7',
    date: '2026-10-22',
    title: 'Mod không xoá thẻ, có lịch sử bộ thẻ',
    status: 'released',
    changes: {
      fixed: ['Đăng nhập Google trên iPad/iPhone (Safari, Chrome): chọn tài khoản xong không còn bị đưa về trang đầu.'],
      added: [
        'Nút "Ẩn thẻ" / "Hiện lại thẻ" trong trình soạn: thẻ ẩn vẫn nằm trong bộ thẻ nhưng Member không thấy khi học.',
        'Lịch sử bộ thẻ: mỗi lần lưu, bản cũ được cất lại. Admin bấm "Lịch sử" trong trình soạn để xem và khôi phục bản trước (khôi phục nhầm vẫn quay lại được).'
      ],
      improved: [
        'Mod được thêm, sửa, ẩn thẻ và duyệt đề xuất sửa thẻ của Member; không còn quyền xoá thẻ, xoá bộ thẻ, xoá ảnh hay bỏ bộ thẻ khỏi mục lục. Luật Firestore chặn cả khi gọi thẳng, và bắt mỗi lần Mod sửa phải cất bản cũ vào lịch sử.'
      ]
    }
  },
  {
    version: '0.5.6',
    date: '2026-10-22',
    title: 'Thêm mẫu thẻ một ý, hỏi ngược, so sánh',
    status: 'released',
    changes: {
      added: ['Mẫu thẻ mới trong nút "Mẫu": Cơ: nguyên ủy, Cơ: bám tận, Cơ: thần kinh (mỗi thẻ hỏi một ý), Hỏi ngược ("Cơ nào …?") và So sánh ("… và … khác nhau ở điểm nào?").'],
      improved: ['Mẫu Sờ nắn cơ chỉ còn Tư thế bắt đầu và Yêu cầu bệnh nhân; nguyên ủy, bám tận đã có thẻ riêng.']
    }
  },
  {
    version: '0.5.5',
    date: '2026-10-21',
    title: 'Mẫu thẻ, nút bấm có hiệu ứng',
    status: 'released',
    changes: {
      added: ['Nút "Mẫu" trong trình soạn thẻ: bấm là hiện danh sách mẫu để điền nhanh (có sẵn mẫu Cơ: NU-BT-TK-CN, Chức năng cơ, Sờ nắn cơ), con trỏ đặt sẵn ở chỗ "…" để gõ tiếp. Có thể lưu thẻ đang soạn làm mẫu mới hoặc xoá mẫu; mẫu dùng chung cho Admin/Mod trên mọi máy.'],
      improved: ['Các nút chữ (Hôm nay, Cập nhật, Huỷ…), nút tròn, nút viền và nút đen đều đổi màu nhẹ và phóng to/nhấc lên một chút khi rê chuột hoặc chọn bằng bàn phím, để dễ biết đó là nút bấm được.']
    }
  },
  {
    version: '0.5.4',
    date: '2026-10-20',
    title: 'Lấy lịch HIU luôn về web chính thức',
    status: 'released',
    changes: {
      fixed: ['Nút dấu trang "Lấy lịch HIU" luôn mở và gửi lịch về web chính thức thanhhoang.web.app (trước đây nếu kéo nút từ bản Local thì nút mở bản Local). Bảng Cập nhật ghi rõ lịch sẽ được gửi về đâu.']
    }
  },
  {
    version: '0.5.3',
    date: '2026-10-20',
    title: 'Phòng học, Thư viện gọn hơn',
    status: 'released',
    changes: {
      improved: [
        'Phòng học và Thư viện bỏ tiêu đề lớn, nội dung sát lên đầu trang; mục đang chọn trên thanh đầu trang tô màu pastel. Khi học, các nút Lại / Khó / Được / Dễ nằm sát đáy màn hình.',
        'Thư viện: ô tìm kiếm nằm ngay dưới hàng Học kỳ / Học phần / Tài liệu. Nút kính lúp trên thanh đầu trang giờ mở Thư viện và đặt con trỏ vào ô tìm kiếm.',
        'Sửa lỗi trình soạn thẻ bị tràn ngang khi cửa sổ trình duyệt hẹp: luôn co vừa bề ngang trang, tên buổi dài thì xuống dòng hoặc cắt bằng "…".',
        'Menu tài khoản: bấm ra ngoài (hoặc Esc) là đóng. Mục Thông tin chỉ hiện 2 phiên bản mới nhất, bấm "Xem tất cả" để mở cả danh sách.'
      ]
    }
  },
  {
    version: '0.5.2',
    date: '2026-10-19',
    title: 'Học lại cả bộ thẻ, trình soạn thẻ rộng rãi hơn',
    status: 'released',
    changes: {
      improved: [
        'Nút Lại / Khó / Được / Dễ: số phím đứng trước chữ (ví dụ "1   Lại"); thời gian ôn lại ẩn, chỉ hiện khi rê chuột vào nút.',
        'Trình soạn thẻ: bấm một thẻ ở cuối danh sách không còn bị cuộn lên đầu. Đang soạn dở mà bấm thẻ khác thì mở cửa sổ xem thẻ đó để so sánh (thẻ đang soạn giữ nguyên), có nút Mở thẻ này để sửa.',
        'Trình soạn thẻ phủ hết màn hình: thông tin bộ thẻ gọn một hàng (Bộ thẻ · Đã đăng · tên buổi · học phần • giảng viên), danh sách thẻ thẳng lề với các nút thêm thẻ, ô nhập giãn hết chỗ trống, nút Xoá thẻ / Lưu thẻ ở góc dưới phải.',
        'Trình soạn thẻ có phím tắt: Cmd/Ctrl + Enter lưu thẻ, Cmd/Ctrl + Delete xoá thẻ đang làm.',
        'Học xong bộ thẻ có thêm 2 nút: "Học, học nữa, học mãi" học lại cả bộ từ đầu (không làm đổi lịch ôn, lượt học vẫn được cộng dồn) và "Biết đủ là hạnh phúc" quay về Thư viện đúng môn, đúng giảng viên.'
      ]
    }
  },
  {
    version: '0.5.1',
    date: '2026-10-19',
    title: 'Sửa thẻ Anki khi học, kéo thả và tìm kiếm trong trình soạn',
    status: 'released',
    changes: {
      improved: [
        'Tài khoản User, Guest (và Admin, Mod) cũng thấy hai tab Sự kiện / Lịch học; bấm Lịch học sẽ báo "Lịch học chỉ hỗ trợ tài khoản Member".',
        'Học Anki: số thẻ Mới / Đang học / Đến hạn nằm giữa, bên phải có nút Sửa thẻ. Member sửa thẻ thì bản sửa chỉ dùng cho mình và được gửi Admin (nút "Lưu và báo admin"); Admin xem phần khác nhau ở Phòng học, bấm Đồng ý thì mọi Member thấy thẻ mới, Từ chối thì Member đó quay về thẻ cũ. Admin/Mod sửa là lưu thẳng vào bộ thẻ.',
        'Trình soạn thẻ Anki: đè chuột lên một thẻ trong danh sách rồi kéo để đổi thứ tự (thả ra là lưu). Nút Tìm kiếm dưới "+ Che ảnh": gõ chữ (có dấu hay không đều được) là hiện ngay các thẻ có câu hỏi/đáp án khớp; nút × xoá chữ và đóng tìm kiếm.',
        'Học Anki: câu hỏi và đáp án căn lề trái; nút đánh giá ghi gọn "Lại (1 phút)"; phím Space (sau khi hiện đáp án) luôn là Được.'
      ]
    }
  },
  {
    version: '0.5.0',
    date: '2026-10-17',
    title: 'Anki ngay trên web: soạn thẻ và học trong Phòng học',
    status: 'released',
    changes: {
      added: [
        'Nút Anki của từng buổi học giờ là bộ thẻ của buổi đó. Admin/Mod bấm vào để soạn thẻ theo 3 dạng: trắc nghiệm 5 lựa chọn, thẻ lật (có thể tạo thêm chiều ngược) và che ảnh (kéo chuột vẽ ô che trên ảnh, mỗi ô là một câu hỏi).',
        'Bộ thẻ có Nháp / Đã đăng: Member chỉ thấy và học bộ thẻ đã đăng. User, Guest vẫn thấy biểu tượng, bấm vào báo chỉ dành cho Member.',
        'Phòng học: mỗi buổi có bộ thẻ hiện dưới tên giảng viên, các cột Mới / Đang học / Đến hạn là số thật. Bấm tên bộ thẻ (hoặc học phần, giảng viên để học gộp) → Học ngay.',
        'Học như Anki: 4 nút Lại / Khó / Được / Dễ kèm thời gian ôn lại, lịch ôn tự tính (SM-2), 20 thẻ mới mỗi ngày cho mỗi bộ, có nút Học thêm 20 thẻ mới. Phím tắt: Space hiện đáp án, 1–4 đánh giá, 1–5 hoặc A–E chọn đáp án trắc nghiệm.',
        'Member bấm Anki ở Thư viện là vào thẳng bộ thẻ trong Phòng học; nút Anki lớn cạnh tên giảng viên mở mọi bộ thẻ của giảng viên đó.',
        'Sao lưu dữ liệu có thêm bộ thẻ Anki và ảnh (khôi phục chỉ ghi bộ thẻ mới hơn, không xoá gì).'
      ],
      improved: [
        'Tiết kiệm lượt đọc/ghi Firebase: cả bộ thẻ nằm trong 1 tài liệu, nhớ trên máy và chỉ tải lại khi có sửa; tiến độ học gom lại rồi lưu một lần (khi học xong, rời trang hoặc mỗi 50 thẻ); ảnh nén còn khoảng 100–200 KB và mỗi máy chỉ tải một lần.',
        'Lịch học (ô màu theo ngày) và tiến độ lưu theo tài khoản, học trên điện thoại hay máy tính đều cộng chung.',
        'Lịch tháng: đổi tên hai lịch thành Sự kiện (chỉ sự kiện) và Lịch học (lịch học từ TKB HIU kèm sự kiện). Mũi tên đổi tháng và nút Hôm nay chuyển xuống dưới tên tháng; góc phải hiện ngày quét TKB gần nhất, ví dụ "17.10.2026 (2 ngày trước)" (Admin xem theo tài khoản Member thử nghiệm).',
        'Lịch tháng: chữ Cập nhật và giờ quét nằm cùng một dòng ("Cập nhật vào lúc …"); ô hôm nay tô màu pastel cam đất.',
        'Deadline có thêm các buổi học đã đánh dấu sao. Nút cờ lê ở mỗi deadline để sửa tên, thông báo hoặc xoá khỏi danh sách.',
        'Nhấp đôi vào một ngày ở tab Lịch học để tự thêm nội dung ngoài TKB (học thêm, tăng tiết, sự kiện…): giờ, phòng, giảng viên, ghi chú; hiện chấm tím "Học thêm" và sửa/xoá bằng nút cờ lê. Cập nhật TKB không làm mất các nội dung này.',
        'Cập nhật TKB an toàn hơn: chỉ thay các tuần vừa đọc từ HIU, giữ nguyên lịch các tuần sau đó; nút Lấy lịch HIU đọc tiếp qua tối đa 4 tuần trống liền nên không dừng giữa kỳ nghỉ Tết.',
        'Nút cờ lê ở mỗi buổi học để sửa buổi sai (giờ, học phần, loại, phòng, giảng viên, tạm ngưng) hoặc ẩn buổi. Phần sửa được giữ khi cập nhật TKB; nếu HIU đổi hay bỏ buổi đó, web báo để chọn giữ bản sửa hay dùng lịch HIU mới.',
        'Tab Sự kiện chỉ hiện ngày lễ lớn và sự kiện Admin thêm, tab Lịch học chỉ hiện buổi học (TKB và học thêm). Dòng "Cập nhật vào lúc …" nằm ngang hàng với nút Hôm nay.',
        'Ghi chú gọn lại: mỗi ghi chú là một thẻ riêng, bấm vào để sửa hoặc xoá, bấm "Nhấp để thêm ghi chú" để thêm mới. Ghi chú lưu theo tài khoản (trước đây chỉ lưu trong trình duyệt) và có trong sao lưu.',
        'Sao lưu dữ liệu giờ gồm cả dữ liệu riêng của Member: buổi có sao, nội dung tự thêm, deadline đã sửa, buổi học đã sửa, ghi chú, tiến độ và lịch học Anki (khôi phục chỉ gộp thêm, không xoá).'
      ],
      removed: ['Nút "Lấy lịch Member" của Admin (tab Sự kiện không còn hiện lịch học).']
    }
  },
  {
    version: '0.4.4',
    date: '2026-10-16',
    title: 'Mở đúng vị trí giảng viên từ lịch',
    status: 'released',
    changes: {
      fixed: ['Bấm tên giảng viên trên lịch, Thư viện cuộn đúng tới giảng viên đó (trước đây lệch do danh sách buổi học tải sau).']
    }
  },
  {
    version: '0.4.3',
    date: '2026-10-16',
    title: 'Chọn lịch Admin / Personal, lịch học chung, sửa Phòng học',
    status: 'released',
    changes: {
      added: [
        'Phòng khách có nút chọn lịch: Admin (lịch chung) và Personal (lịch học riêng). Web nhớ lựa chọn lần trước.',
        'Admin bấm "Lấy lịch Member" để đăng lịch học của tài khoản Member thử nghiệm lên lịch chung, mọi tài khoản đều xem được.'
      ],
      removed: ['Dòng "Hôm nay · Một ngày có chủ đích" và nút "Bắt đầu học" ở Phòng khách.'],
      fixed: ['Mục Phòng học trên menu mở được bình thường (trước đó bấm vào không có phản hồi).']
    }
  },
  {
    version: '0.4.2',
    date: '2026-10-16',
    title: 'Tuần và học kỳ, tên bài trên lịch, đánh dấu ngày quan trọng',
    status: 'released',
    changes: {
      added: [
        'Phòng khách: ngày đầy đủ ở lề trái, "Tuần 41, Học kỳ 4" ở lề phải. Tuần tính từ thứ Hai, tuần 1 bắt đầu từ thứ Hai đầu tiên của năm; học kỳ tính từ ngày sinh hoạt cấp Trường.',
        'Lịch ở Phòng khách hiện tên bài giảng ngay dưới loại buổi (lấy tên Member đã gõ, nếu chưa có thì lấy tên Admin đã đăng).',
        'Ngôi sao dưới giờ học để đánh dấu ngày quan trọng: bấm vào sao đổ vàng có hào quang nhẹ, ô ngày trên lịch đổi nền vàng pastel.',
        'Bổ sung 17 buổi học đầu HK4 (25/08–19/09/2026) từ lịch học tín chỉ mà lần cập nhật từ HIU chưa đọc được.'
      ],
      improved: [
        'Trạng thái học kỳ trong Thư viện (Đã xong / Đang học / Sắp tới) tự đổi theo ngày.',
        'Khi chuyển tài khoản thử nghiệm bị lỗi, menu giữ nguyên và báo rõ lý do.'
      ]
    }
  },
  {
    version: '0.4.1',
    date: '2026-10-16',
    title: 'Sửa tên hiển thị, tài khoản thử nghiệm trên bản chính thức',
    status: 'released',
    changes: {
      fixed: [
        'Chữ cái đại diện và lời chào lấy đúng tên (bỏ biệt danh trong ngoặc), ví dụ "Trần Thanh Hoàng (Taurus)" → H, "Hoàng".',
        'Tên tài khoản thử nghiệm đặt theo tên gọi: Hoàng Mod, Hoàng Member, Hoàng User.'
      ],
      improved: ['Admin dùng được các tài khoản thử nghiệm Mod, Member, User trên bản chính thức.']
    }
  },
  {
    version: '0.4.0',
    date: '2026-10-16',
    title: 'Lịch học HIU, buổi học và tài nguyên nhanh',
    status: 'released',
    changes: {
      added: [
        'Mục Thông tin trong menu tài khoản: xem các phiên bản và nội dung cập nhật.',
        'Admin sao lưu và khôi phục dữ liệu (link tài liệu, buổi học, lịch HIU, tên bài giảng) để chuyển giữa Local, Dev và Production mà không mất gì.',
        'Chạy thử toàn bộ web ngay trên máy (Local) với dữ liệu riêng, không ảnh hưởng Dev và Production.',
        'Admin đổi nhanh giữa các loại tài khoản Admin, Mod, Member, User, Guest để kiểm tra.',
        'Lịch tháng ở Phòng khách (tuần bắt đầu từ thứ 2), tự có ngày lễ Việt Nam; Admin thêm được sự kiện chung.',
        'Lịch học riêng lấy từ HIU cho Member: nút Cập nhật, chấm màu theo buổi và loại tiết, số buổi đã học (x) và (y).',
        'Deadline hiển thị các ngày thi sắp tới.',
        'Bấm tên học phần hoặc giảng viên trong lịch để mở thẳng học phần đó ở Thư viện.',
        'Danh sách học kỳ, học phần, tín chỉ và giảng viên được lưu trên database.',
        'Danh sách buổi học theo từng giảng viên, tên bài giảng viết được nhiều dòng; Admin sửa, đăng công khai hoặc ẩn.',
        'Link nhanh cho từng buổi học: Slide, Photo, Audio, Doc, Anki.',
        'Gắn link Drive cho các học phần HK IV; thêm cô Giảng Viên Trinh vào danh sách giảng viên.'
      ],
      improved: [
        'Lời chào đổi theo giờ trong ngày và gọi đúng tên; ngày tháng lấy theo lịch thật.',
        'Menu tài khoản gọn hơn: chữ cái đại diện theo tên, hiện loại tài khoản kèm email, bỏ mã UID.',
        'Phân quyền tài nguyên Thư viện theo loại tài khoản; tài nguyên đã có link luôn hiện sáng, tài khoản chưa được dùng sẽ được báo "Tài nguyên này chỉ hỗ trợ cho Member".',
        'Bộ icon tài nguyên mềm mại, tươi sáng hơn.'
      ],
      fixed: [
        'Đăng nhập Google vẫn chạy được khi trình duyệt chặn cửa sổ bật lên.',
        'Mở trang từ HIU không còn tự quay về tài khoản Admin.',
        'Cập nhật lịch HIU không làm mất các tuần đã có trước đó.'
      ],
      removed: ['Mục Timeline ở Phòng khách.']
    }
  },
  {
    version: '0.3.0',
    date: '2026-10-14',
    title: 'Phân quyền và quản trị tài khoản',
    status: 'released',
    changes: {
      added: [
        'Trang Quản lý người dùng cho Admin: xem, duyệt, đổi vai trò và khoá tài khoản.',
        'Tài khoản con do Admin hoặc Mod tạo và quản lý.',
        'Cấp quyền đóng góp tài liệu theo học phần; tài liệu gửi lên chờ duyệt.',
        'Lớp bảo vệ App Check cho các chức năng chạy trên máy chủ (bản Dev).'
      ],
      improved: ['Quy tắc bảo mật database chặt hơn theo từng vai trò.']
    }
  },
  {
    version: '0.2.0',
    date: '2026-10-12',
    title: 'Dữ liệu riêng cho từng tài khoản',
    status: 'released',
    changes: {
      added: [
        'Mỗi tài khoản có vùng dữ liệu riêng trên database.',
        'Tách hai môi trường Dev (thử nghiệm) và Production (chính thức).',
        'Nền tảng phân quyền: Admin, Mod, Member, User, Guest.'
      ]
    }
  },
  {
    version: '0.1.0',
    date: '2026-10-12',
    title: 'Ra mắt My Home',
    status: 'released',
    changes: {
      added: [
        'Phòng khách, Thư viện và Phòng học.',
        'Đăng nhập bằng Google, lưu dữ liệu trên Firebase.',
        'Thư viện theo học kỳ, học phần và giảng viên, gắn link Google Drive.'
      ]
    }
  }
];

export const CURRENT_VERSION = CHANGELOG[0].version;
