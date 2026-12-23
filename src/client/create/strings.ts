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
