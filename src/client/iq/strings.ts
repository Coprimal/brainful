import { addMessages } from "../i18n";
import "../level/strings";
import "./next.ts";

// The weekly IQ test: its pages, the ready card and the test itself; the card
// on Home has its own texts (HomeCard.tsx, next.ts). Undo, Reset, the guide,
// "Time's up" and "Next" (`help.next`) are those of a level.

addMessages({
  en: {
    // The page of the test
    "iq.intro":
      "{size} puzzles, each of a different type. Solve one and the next is harder; miss one and it is easier.",
    "iq.length": "About 25 minutes, at one go or within 24 hours.",
    "iq.weekly": "You can take it once a week.",
    "iq.faster": "A faster solve scores higher.",
    "iq.clock":
      "The clock of a started puzzle never stops, not even when you close the page.",
    "iq.leftOver":
      "Puzzles left 24 hours after your first Start count as not solved.",
    "iq.known": "Puzzles you know can come back in another form.",
    "iq.ownScore":
      "Brainful made this score up itself, from how hard your puzzles were and how fast you solved them. It follows no standard and is not a real IQ, so take it only as a fun guide.",
    "iq.ends":
      "0% means no puzzle solved, 100% all {size} solved in under a quarter of their time.",
    "iq.guest": "You need an account: your results are saved to it.",
    "iq.begin": "Start the test",
    "iq.beginNote": "Nothing is timed until you start the first puzzle.",
    "iq.goOn": "Go on",
    "iq.openUntil": "Your test is open until {time}.",
    "iq.about": "About the test",

    // The ready card
    "iq.progress": "Puzzle {n} of {size}",
    "iq.limit": "Time limit: {time}",
    "iq.clockStarts": "The clock starts when you press Start.",
    "iq.once": "You can hand in only once.",
    "iq.start": "Start",
    "iq.replaced":
      "That puzzle is no longer here, so you get another one. Its clock has not started.",

    // A puzzle
    "iq.skip": "Skip",
    "iq.skipSure": "Press again to skip",
    "iq.skipNote": "A skipped puzzle counts as not solved.",
    "iq.handIn": "Hand in",
    "iq.change": "Change answers",
    "iq.checking": "Checking…",
    "iq.resending": "Connection lost. Trying again…",
    "iq.skipped": "Skipped",
    "iq.again": "Try again",
    // As core/iq.ts numbers them; also in "iq.mark"
    "iq.outcome.0": "Not solved",
    "iq.outcome.1": "Solved",
    "iq.outcome.2": "Solved in under half the time",
    "iq.outcome.3": "Solved in under a quarter of the time",
    "iq.renewed": "This puzzle was renewed. Please solve it again.",
    "iq.late":
      "Your answer arrived after the time was up, so this one does not count.",
    "iq.signedOut": "You are signed out. Sign in to go on with the test.",
    "iq.toResult": "See the result",

    // The result
    "iq.result": "Your result",
    "iq.lastResult": "Your last result",
    "iq.brainPower": "of your brain power used",
    "iq.range": "Most likely between {low}% and {high}%",
    "iq.solvedOf": "{n} of {size} puzzles solved",

    // Sharing it
    "iq.share": "Share your result",
    "iq.shareRatio": "Shape of the picture",
    "iq.shareText":
      "I used {n}% of my brain power in Brainful's IQ test. How about you?",
    // In the picture, for others to read
    "iq.shareOf": "of my brain power used",
    "iq.shareNote": "IQ test made and scored by Brainful",
    "iq.shareSave": "Save image",
    "iq.shareCopyImage": "Copy image",
    "iq.shareCopyText": "Copy text",
    "iq.shareSites":
      "These sites do not take the image, and some take only the link. Save or copy the image and the text, then add them to your post.",
    "iq.marks": "Your {size} puzzles",
    "iq.mark": "Puzzle {n}, {type}: {outcome}",
    "iq.markLeft": "Puzzle {n}: not started, counts as not solved",
    "iq.trendUp":
      "Your latest tests are {n} percentage points higher than the ones before.",
    "iq.trendDown":
      "Your latest tests are {n} percentage points lower than the ones before.",
    "iq.wasLeft":
      "This test was not finished within 24 hours, so it was scored as it was. The puzzles left count as not solved.",
  },
  vi: {
    "iq.intro":
      "{size} câu đố, mỗi câu một thể loại. Giải được thì câu sau khó hơn, không giải được thì câu sau dễ hơn.",
    "iq.length": "Khoảng 25 phút, làm một mạch hoặc trong vòng 24 giờ.",
    "iq.weekly": "Mỗi tuần bạn làm được một bài.",
    "iq.faster": "Giải càng nhanh, điểm càng cao.",
    "iq.clock":
      "Khi một câu đã bắt đầu, đồng hồ không bao giờ dừng, kể cả khi bạn đóng trang.",
    "iq.leftOver":
      "Sau 24 giờ kể từ lần bấm Bắt đầu đầu tiên, các câu còn lại tính là không giải được.",
    "iq.known": "Câu đố bạn từng gặp có thể trở lại dưới dạng khác.",
    "iq.ownScore":
      "Điểm này do chính Brainful tự đặt ra, dựa trên độ khó của các câu đố và tốc độ giải của bạn. Nó không theo chuẩn nào và không phải IQ thật, nên bạn chỉ nên tham khảo cho vui.",
    "iq.ends":
      "0% là không giải được câu nào, 100% là giải cả {size} câu khi chưa hết một phần tư thời gian.",
    "iq.guest": "Bạn cần có tài khoản: kết quả được lưu vào đó.",
    "iq.begin": "Bắt đầu làm bài",
    "iq.beginNote": "Chưa tính giờ cho đến khi bạn bắt đầu câu đầu tiên.",
    "iq.goOn": "Làm tiếp",
    "iq.openUntil": "Bài của bạn còn mở đến {time}.",
    "iq.about": "Về bài kiểm tra",

    "iq.progress": "Câu {n} trên {size}",
    "iq.limit": "Thời gian: {time}",
    "iq.clockStarts": "Đồng hồ chạy khi bạn bấm Bắt đầu.",
    "iq.once": "Bạn chỉ được nộp một lần.",
    "iq.start": "Bắt đầu",
    "iq.replaced":
      "Câu đố đó không còn nữa nên bạn nhận một câu khác. Đồng hồ chưa chạy.",

    "iq.skip": "Bỏ qua",
    "iq.skipSure": "Bấm lần nữa để bỏ qua",
    "iq.skipNote": "Câu bỏ qua tính là không giải được.",
    "iq.handIn": "Nộp bài",
    "iq.change": "Sửa lại",
    "iq.checking": "Đang kiểm tra…",
    "iq.resending": "Mất kết nối. Đang thử lại…",
    "iq.skipped": "Đã bỏ qua",
    "iq.again": "Thử lại",
    "iq.outcome.0": "Không giải được",
    "iq.outcome.1": "Đã giải được",
    "iq.outcome.2": "Đã giải được khi chưa hết nửa thời gian",
    "iq.outcome.3": "Đã giải được khi chưa hết một phần tư thời gian",
    "iq.renewed": "Câu này vừa được làm mới. Bạn hãy giải lại nhé.",
    "iq.late": "Câu trả lời đến sau khi hết giờ nên câu này không được tính.",
    "iq.signedOut": "Bạn đã đăng xuất. Hãy đăng nhập để làm tiếp bài.",
    "iq.toResult": "Xem kết quả",

    "iq.result": "Kết quả của bạn",
    "iq.lastResult": "Kết quả gần nhất của bạn",
    "iq.brainPower": "công suất não bộ bạn đã dùng",
    "iq.range": "Nhiều khả năng từ {low}% đến {high}%",
    "iq.solvedOf": "Giải được {n} trên {size} câu",

    "iq.share": "Chia sẻ kết quả",
    "iq.shareRatio": "Tỷ lệ ảnh",
    "iq.shareText":
      "Mình đã dùng {n}% công suất não bộ trong bài kiểm tra IQ của Brainful. Còn bạn?",
    "iq.shareOf": "công suất não bộ mình đã dùng",
    "iq.shareNote": "Bài kiểm tra IQ do Brainful soạn và chấm điểm",
    "iq.shareSave": "Lưu ảnh",
    "iq.shareCopyImage": "Sao chép ảnh",
    "iq.shareCopyText": "Sao chép chữ",
    "iq.shareSites":
      "Các trang này không nhận ảnh, có trang chỉ nhận liên kết. Bạn hãy lưu hoặc sao chép ảnh và chữ rồi thêm vào bài đăng.",
    "iq.marks": "{size} câu đố của bạn",
    "iq.mark": "Câu {n}, {type}: {outcome}",
    "iq.markLeft": "Câu {n}: chưa bắt đầu, tính là không giải được",
    "iq.trendUp":
      "Các bài gần đây của bạn cao hơn các bài trước đó {n} điểm phần trăm.",
    "iq.trendDown":
      "Các bài gần đây của bạn thấp hơn các bài trước đó {n} điểm phần trăm.",
    "iq.wasLeft":
      "Bài này chưa làm xong trong 24 giờ nên được chấm theo những gì đã có. Các câu còn lại tính là không giải được.",
  },
});
