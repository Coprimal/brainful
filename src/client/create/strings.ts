import { addMessages } from "../i18n";

// The pages /create and /create/:id.
addMessages({
  en: {
    "create.title": "Create",
    "create.guest":
      "Make your own levels: draw the board, see how hard it is, then play it. Sign in to start; your drafts are saved to your account.",
    "create.new": "New level",
    "create.soon": "Coming soon",
    "create.drafts": "Drafts",
    "create.noDrafts": "No drafts yet.",
    "create.published": "Published",
    "create.noPublished": "Nothing published yet.",
    "create.untitled": "Untitled",
    "create.open": "Open",
    "create.copy": "Duplicate",
    "create.more": "More",
    "create.delete": "Delete",
    "create.noEditor": "This kind of level cannot be edited here right now.",
    "create.limit":
      "You have {n} drafts, the most there can be. Delete one first.",
    "create.play": "Play",
    "create.share": "Share",
    "create.takeDown": "Take down",
    "create.played": "{plays} plays · {solves} solved",
    "create.playedOnce": "1 play · {solves} solved",
    "create.takenDown": "Taken down",
    "create.removed.offensive-title": "Removed: offensive title or nickname",
    "create.removed.broken": "Removed: it cannot be solved or is broken",
    "create.removed.copied": "Removed: it copies someone else's level",
    "create.removed.other": "Removed by the admin",
    "create.added":
      "Added to the main levels as {level}. It goes live after pnpm levels:stamp and the next publish.",
    "create.look": "Look at it",
    "takeDown.title": "Take this level down?",
    "takeDown.text":
      'Nobody can play "{title}" any more, and it cannot be published again. You can still duplicate it.',
    "delete.title": "Delete this level?",
    "delete.text": '"{title}" will be gone for good.',

    "edit.guest":
      "Sign in to edit this level. Edits that were not sent yet stay in this browser.",
    "edit.notFound":
      "This level is not there. It may be deleted, or belong to another account.",
    "edit.broken":
      'This level is damaged and cannot be opened. "Start over" replaces it with an empty board.',
    "edit.startOver": "Start over",
    "edit.loadFailed": "The editor could not load.",
    "edit.name": "Title",
    "edit.nameRule": "At most {n} characters, none of them hidden.",
    "edit.redo": "Redo",
    "edit.play": "Test play",

    "edit.publish": "Publish",
    "publish.unfinished":
      "This level is not finished yet. The box below the board says what is missing.",
    "publish.checking": "The check is still running. Try again in a moment.",
    "publish.unchecked":
      "The check has not found exactly one solution yet. The box below the board says more.",
    "publish.unsolved": "Solve it once in a test play first.",
    "publish.badTitle":
      "This title is too long or has hidden characters. Change it first.",
    "publish.where": "Where to publish",
    "publish.main": "Main levels",
    "publish.community": "Community",
    "publish.public": "Everyone can see it and play it.",
    "publish.final":
      "It cannot be changed afterwards, only duplicated or taken down.",
    "publish.nickname":
      'Your nickname "{name}" is shown, also when you are anonymous on the leaderboards.',
    "publish.mainPublic": "It goes into levels/, for everyone to play.",
    "publish.mainStars": "It pays stars, like all main levels.",
    "publish.mainFinal": "Once it is committed, it cannot be taken back.",
    "publish.notHere":
      "Admin mode has no Community levels, and main levels are added on the dev server.",
    "publish.busyNow": "Publishing…",
    "publish.done": "Published",
    "publish.soon":
      "It may take half a minute until the Community tab shows it.",
    "publish.challenge": "Challenge a friend",
    "publish.play": "Play it",
    "publish.offline":
      "No connection, so nothing was published. Your edits are kept on this device.",
    "publish.conflict":
      "This level was also changed somewhere else. Close this, then choose which one to keep.",
    "publish.stale":
      "This level has changed since you opened it. Close this to load the newest one, then publish again.",
    "publish.wrong":
      "Your solve does not fit this level any more. Solve it again in a test play.",
    "publish.daily-limit":
      "You have published {n} levels today, the most for one day. The next day starts at midnight UTC.",
    "publish.published-before": "You have already published this very board.",
    "publish.removed-before":
      "This board was taken down by the admin, so it cannot be published again.",
    "publish.refused":
      "This level was not accepted. Reload the page, then try again.",
    "publish.signed-out":
      "You are signed out, so nothing was published. Your level is saved.",
    "publish.busy": "The server is busy right now. Try again in a moment.",
    "publish.lost":
      "The connection was lost. Just try again: it will not be published twice.",
    "publish.duplicate": "Nothing was added. The same board as",
    "publish.invalid": "This cannot be a main level as it is.",

    "size.width": "Width",
    "size.widthLess": "Reduce width",
    "size.widthMore": "Increase width",
    "size.height": "Height",
    "size.heightLess": "Reduce height",
    "size.heightMore": "Increase height",

    "save.saved": "Saved",
    "save.saving": "Saving…",
    "save.offline": "Not sent, kept on this device",
    "save.notLoaded": "No connection. Trying again…",
    "save.not": "Not saved",
    "save.locked": "View only",
    "save.conflict":
      "This level was also changed somewhere else. Which one do you want to keep?",
    "save.keepMine": "Keep mine",
    "save.useOther": "Use the other one",
    "save.signed-out":
      "You are signed out. Your edits are kept in this browser; sign in to save them.",
    "save.signedOutFirst": "You are signed out. Sign in to open this level.",
    "save.adminEnded":
      "Admin mode has ended. Your edits are kept in this browser; turn it on again to save them.",
    "save.adminEndedFirst":
      "Admin mode has ended. Turn it on again to open this level.",
    "save.toAdmin": "Go to Admin",
    "save.elsewhere": "You are editing this level in another tab.",
    "save.editHere": "Edit here",
    "save.gone": "This level is no draft any more, so it cannot be changed.",
    "save.goneUnsent":
      "This level is no draft any more, so your last edits could not be saved. A copy will have them.",
    "save.refused":
      "This level cannot be saved, it may be too big. Make it smaller, then go on in a copy.",

    "check.checking": "Checking…",
    "check.unsolvable": "This level cannot be solved as it is.",
    "check.several": "This level has more than one solution.",
    "check.second": "A second one is shown on the board.",
    "check.unknown": "Too many possibilities to check. Add more clues.",
    "check.failed":
      "The check could not run, so no test play yet. The level itself may be fine.",
    "check.retry": "Try again",
    "check.noPlay": "You can test play once the check has found a solution.",
    "check.solved": "You solved it",
  },
  vi: {
    "create.title": "Sáng tạo",
    "create.guest":
      "Tự làm màn chơi của riêng bạn: vẽ bàn chơi, xem độ khó rồi chơi thử. Hãy đăng nhập để bắt đầu; bản nháp được lưu vào tài khoản của bạn.",
    "create.new": "Màn mới",
    "create.soon": "Sắp có",
    "create.drafts": "Bản nháp",
    "create.noDrafts": "Chưa có bản nháp nào.",
    "create.published": "Đã đăng",
    "create.noPublished": "Chưa đăng màn nào.",
    "create.untitled": "Chưa đặt tên",
    "create.open": "Mở",
    "create.copy": "Tạo bản sao",
    "create.more": "Thêm",
    "create.delete": "Xóa",
    "create.noEditor": "Hiện chưa chỉnh sửa được loại màn chơi này ở đây.",
    "create.limit":
      "Bạn đã có {n} bản nháp, mức nhiều nhất có thể. Hãy xóa bớt một bản.",
    "create.play": "Chơi",
    "create.share": "Chia sẻ",
    "create.takeDown": "Gỡ xuống",
    "create.played": "{plays} lượt chơi · {solves} lượt giải được",
    "create.playedOnce": "1 lượt chơi · {solves} lượt giải được",
    "create.takenDown": "Đã gỡ xuống",
    "create.removed.offensive-title": "Bị gỡ: tên màn hoặc biệt danh phản cảm",
    "create.removed.broken": "Bị gỡ: không giải được hoặc bị lỗi",
    "create.removed.copied": "Bị gỡ: sao chép màn của người khác",
    "create.removed.other": "Bị quản trị viên gỡ",
    "create.added":
      "Đã thêm vào các màn chính: {level}. Màn sẽ lên trang sau khi chạy pnpm levels:stamp và lần phát hành tiếp theo.",
    "create.look": "Xem màn này",
    "takeDown.title": "Gỡ màn này xuống?",
    "takeDown.text":
      'Sẽ không ai chơi được "{title}" nữa, và không thể đăng lại. Bạn vẫn có thể tạo bản sao.',
    "delete.title": "Xóa màn này?",
    "delete.text": '"{title}" sẽ bị xóa vĩnh viễn.',

    "edit.guest":
      "Hãy đăng nhập để chỉnh sửa màn này. Những thay đổi chưa gửi vẫn nằm trong trình duyệt này.",
    "edit.notFound":
      "Không có màn này. Có thể nó đã bị xóa, hoặc thuộc về tài khoản khác.",
    "edit.broken":
      'Màn này bị hỏng nên không mở được. "Làm lại từ đầu" sẽ thay nó bằng một bàn trống.',
    "edit.startOver": "Làm lại từ đầu",
    "edit.loadFailed": "Không tải được trình chỉnh sửa.",
    "edit.name": "Tên màn",
    "edit.nameRule": "Tối đa {n} ký tự, không có ký tự ẩn.",
    "edit.redo": "Làm lại bước vừa hoàn tác",
    "edit.play": "Chơi thử",

    "edit.publish": "Đăng",
    "publish.unfinished":
      "Màn này chưa hoàn chỉnh. Khung bên dưới bàn chơi cho biết còn thiếu gì.",
    "publish.checking": "Vẫn đang kiểm tra. Bạn thử lại sau giây lát nhé.",
    "publish.unchecked":
      "Chưa xác nhận được màn này có đúng một lời giải. Xem thêm ở khung bên dưới bàn chơi.",
    "publish.unsolved": "Hãy chơi thử và giải được màn này một lần trước đã.",
    "publish.badTitle":
      "Tên màn quá dài hoặc có ký tự ẩn. Hãy sửa lại trước đã.",
    "publish.where": "Đăng ở đâu",
    "publish.main": "Màn chính",
    "publish.community": "Cộng đồng",
    "publish.public": "Mọi người đều xem và chơi được.",
    "publish.final":
      "Đăng rồi thì không sửa được nữa, chỉ có thể tạo bản sao hoặc gỡ xuống.",
    "publish.nickname":
      'Biệt danh "{name}" của bạn sẽ hiện ra, kể cả khi bạn đang ẩn danh trên bảng xếp hạng.',
    "publish.mainPublic": "Màn được thêm vào levels/ cho mọi người chơi.",
    "publish.mainStars": "Màn tặng sao như mọi màn chính khác.",
    "publish.mainFinal": "Đã commit thì không rút lại được nữa.",
    "publish.notHere":
      "Chế độ admin không đăng màn cộng đồng; màn chính được thêm trên máy chủ dev.",
    "publish.busyNow": "Đang đăng…",
    "publish.done": "Đã đăng",
    "publish.soon": "Có thể mất nửa phút để màn hiện trong thẻ Cộng đồng.",
    "publish.challenge": "Thách đố bạn bè",
    "publish.play": "Chơi ngay",
    "publish.offline":
      "Không có kết nối nên chưa đăng được. Các thay đổi vẫn được giữ trên máy này.",
    "publish.conflict":
      "Màn này cũng đã được sửa ở nơi khác. Hãy đóng hộp thoại rồi chọn bản muốn giữ.",
    "publish.stale":
      "Màn này đã thay đổi kể từ lúc bạn mở. Hãy đóng hộp thoại để tải bản mới nhất rồi đăng lại.",
    "publish.wrong":
      "Lời giải của bạn không còn khớp với màn này. Hãy chơi thử và giải lại.",
    "publish.daily-limit":
      "Hôm nay bạn đã đăng {n} màn, mức nhiều nhất trong một ngày. Ngày mới bắt đầu lúc nửa đêm giờ UTC.",
    "publish.published-before": "Bạn đã đăng đúng bàn chơi này rồi.",
    "publish.removed-before":
      "Bàn chơi này đã bị quản trị viên gỡ nên không thể đăng lại.",
    "publish.refused":
      "Màn này chưa được chấp nhận. Hãy tải lại trang rồi thử lại.",
    "publish.signed-out":
      "Bạn đã đăng xuất nên chưa đăng được. Màn của bạn vẫn được lưu.",
    "publish.busy": "Máy chủ đang bận. Bạn thử lại sau giây lát nhé.",
    "publish.lost":
      "Bị mất kết nối. Bạn cứ thử lại: màn sẽ không bị đăng hai lần.",
    "publish.duplicate": "Chưa thêm gì cả. Bàn chơi này trùng với",
    "publish.invalid": "Màn này hiện chưa thể làm màn chính.",

    "size.width": "Rộng",
    "size.widthLess": "Giảm chiều rộng",
    "size.widthMore": "Tăng chiều rộng",
    "size.height": "Cao",
    "size.heightLess": "Giảm chiều cao",
    "size.heightMore": "Tăng chiều cao",

    "save.saved": "Đã lưu",
    "save.saving": "Đang lưu…",
    "save.offline": "Chưa gửi, đang giữ trên máy này",
    "save.notLoaded": "Không có kết nối. Đang thử lại…",
    "save.not": "Chưa lưu",
    "save.locked": "Chỉ xem",
    "save.conflict":
      "Màn này cũng đã được sửa ở nơi khác. Bạn muốn giữ bản nào?",
    "save.keepMine": "Giữ bản này",
    "save.useOther": "Dùng bản kia",
    "save.signed-out":
      "Bạn đã đăng xuất. Các thay đổi vẫn được giữ trong trình duyệt này; hãy đăng nhập để lưu.",
    "save.signedOutFirst": "Bạn đã đăng xuất. Hãy đăng nhập để mở màn này.",
    "save.adminEnded":
      "Chế độ admin đã kết thúc. Các thay đổi vẫn được giữ trong trình duyệt này; hãy bật lại để lưu.",
    "save.adminEndedFirst":
      "Chế độ admin đã kết thúc. Hãy bật lại để mở màn này.",
    "save.toAdmin": "Đến trang Admin",
    "save.elsewhere": "Bạn đang chỉnh sửa màn này ở một thẻ khác.",
    "save.editHere": "Chỉnh sửa ở đây",
    "save.gone": "Màn này không còn là bản nháp nên không sửa được nữa.",
    "save.goneUnsent":
      "Màn này không còn là bản nháp nên các thay đổi cuối của bạn chưa lưu được. Bản sao sẽ có chúng.",
    "save.refused":
      "Không lưu được màn này, có thể vì nó quá lớn. Hãy làm nó nhỏ lại rồi tiếp tục trên một bản sao.",

    "check.checking": "Đang kiểm tra…",
    "check.unsolvable": "Màn này hiện không giải được.",
    "check.several": "Màn này có nhiều hơn một lời giải.",
    "check.second": "Lời giải thứ hai đang hiện trên bàn.",
    "check.unknown":
      "Quá nhiều khả năng nên không kiểm tra hết. Hãy thêm dữ kiện.",
    "check.failed":
      "Chưa kiểm tra được nên chưa thể chơi thử. Bản thân màn chơi có thể vẫn ổn.",
    "check.retry": "Thử lại",
    "check.noPlay": "Bạn chơi thử được khi kiểm tra đã tìm ra lời giải.",
    "check.solved": "Bạn đã giải được",
  },
});
