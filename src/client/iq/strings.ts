import { addMessages } from "../i18n";
import "../level/strings";
import "./next.ts";

// The weekly IQ test: its pages, the ready card and the test itself; the card
// on Home has its own texts (HomeCard.tsx, next.ts). Undo, Reset, the guide,
// "Time's up" and "Next" (`help.next`) are those of a level.

addMessages({
  en: {
    // The page of the test
    "iq.intro": "{size} puzzles. How much of your brain do you use?",
    "iq.way": "Solve one and it gets harder, miss one and it gets easier",
    "iq.time": "25 minutes",
    "iq.timeNote": "within 24 hours",
    "iq.week": "Once",
    "iq.weekNote": "a week",
    "iq.fast": "Faster",
    "iq.fastNote": "scores higher",
    "iq.more": "About the clock and the score",
    "iq.clock":
      "The clock of a started puzzle runs on, even when you close the page.",
    "iq.leftOver":
      "Puzzles left 24 hours after your first Start count as not solved.",
    "iq.known": "Puzzles you know can come back in another form.",
    "iq.ownScore":
      "Brainful made this score up itself, from how hard your puzzles were and how fast you solved them. It follows no standard and is not a real IQ, so take it only as a fun guide.",
    "iq.ends":
      "0% means no puzzle solved, 100% all {size} solved in under a quarter of their time.",
    "iq.guest": "You need an account: your results are saved to it.",
    "iq.begin": "Start the test",
    "iq.beginNote": "Nothing is timed yet.",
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
    "iq.lastTest": "Your last test",
    "iq.history": "History",
    "iq.brainPower": "of your brain power used",
    "iq.range": "Most likely between {low}% and {high}%",
    "iq.solvedOf": "{n} of {size} puzzles solved",

    // Sharing it
    "iq.share": "Share your result",
    "iq.shareShort": "Share",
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
    "iq.trendUp": "Up {n} percentage points on your earlier tests.",
    "iq.trendDown": "Down {n} percentage points on your earlier tests.",
    "iq.wasLeft":
      "The 24 hours ran out, so the puzzles left count as not solved.",

    // On the player's own profile; the trend is above
    "iq.noHistory": "Your results will be here after your first test.",
    "iq.averageOf": "Average of the last {n} tests",
    "iq.averageOne": "Average of the last test",
    "iq.averageNone": "Average, last {n} weeks",
    "iq.best": "Best score",
    "iq.tests": "Tests taken",
    "iq.trendNone": "No clear change yet.",
    "iq.legendScore": "Score, with its margin",
    "iq.legendAverage": "Average of the last {n}",
    "iq.point": "{date}: {score}% ({range}), average {average}%",
    "iq.pointAlone": "{date}: {score}% ({range})",
    "iq.numbers": "Show the numbers",
    "iq.date": "Date",
    "iq.score": "Score",
    "iq.scoreRange": "Range",
    "iq.average": "Average",
    "iq.take": "Take the IQ test",
  },
  vi: {
    "iq.intro": "{size} câu đố. Bạn dùng được bao nhiêu phần não bộ?",
    "iq.way": "Giải được thì lên mức khó hơn, không thì xuống",
    "iq.time": "25 phút",
    "iq.timeNote": "trong vòng 24 giờ",
    "iq.week": "1 lần",
    "iq.weekNote": "mỗi tuần",
    "iq.fast": "Càng nhanh",
    "iq.fastNote": "điểm càng cao",
    "iq.more": "Về đồng hồ và cách tính điểm",
    "iq.clock": "Đồng hồ của câu đã bắt đầu vẫn chạy khi bạn đóng trang.",
    "iq.leftOver":
      "Sau 24 giờ kể từ lần bấm Bắt đầu đầu tiên, các câu còn lại tính là không giải được.",
    "iq.known": "Câu đố bạn từng gặp có thể trở lại dưới dạng khác.",
    "iq.ownScore":
      "Điểm này do chính Brainful tự đặt ra, dựa trên độ khó của các câu đố và tốc độ giải của bạn. Nó không theo chuẩn nào và không phải IQ thật, nên bạn chỉ nên tham khảo cho vui.",
    "iq.ends":
      "0% là không giải được câu nào, 100% là giải cả {size} câu khi chưa hết một phần tư thời gian.",
    "iq.guest": "Bạn cần có tài khoản: kết quả được lưu vào đó.",
    "iq.begin": "Bắt đầu làm bài",
    "iq.beginNote": "Chưa tính giờ ngay.",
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
    "iq.lastTest": "Bài gần nhất",
    "iq.history": "Lịch sử",
    "iq.brainPower": "công suất não bộ bạn đã dùng",
    "iq.range": "Nhiều khả năng từ {low}% đến {high}%",
    "iq.solvedOf": "Giải được {n} trên {size} câu",

    "iq.share": "Chia sẻ kết quả",
    "iq.shareShort": "Chia sẻ",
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
    "iq.trendUp": "Tăng {n} điểm phần trăm so với các bài trước đó.",
    "iq.trendDown": "Giảm {n} điểm phần trăm so với các bài trước đó.",
    "iq.wasLeft": "Đã hết 24 giờ nên các câu còn lại tính là không giải được.",

    "iq.noHistory": "Kết quả của bạn sẽ hiện ở đây sau bài đầu tiên.",
    "iq.averageOf": "Trung bình {n} bài gần nhất",
    "iq.averageOne": "Trung bình bài gần nhất",
    "iq.averageNone": "Trung bình, {n} tuần gần nhất",
    "iq.best": "Điểm cao nhất",
    "iq.tests": "Số bài đã làm",
    "iq.trendNone": "Chưa thấy thay đổi rõ rệt.",
    "iq.legendScore": "Điểm, kèm sai số",
    "iq.legendAverage": "Trung bình {n} bài gần nhất",
    "iq.point": "{date}: {score}% ({range}), trung bình {average}%",
    "iq.pointAlone": "{date}: {score}% ({range})",
    "iq.numbers": "Xem số liệu",
    "iq.date": "Ngày",
    "iq.score": "Điểm",
    "iq.scoreRange": "Khoảng điểm",
    "iq.average": "Trung bình",
    "iq.take": "Làm bài kiểm tra IQ",
  },
});
