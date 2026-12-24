import { addMessages, useT } from "../i18n";
import "./prose.css";

// Says what the code does: a change to what is stored, shown or sent (the
// migrations, sign-in, cookies, localStorage) changes this page and its date.
addMessages({
  en: {
    "privacy.title": "Privacy",
    "privacy.updated": "Last updated: December 24, 2026",
    "privacy.lead":
      "This page says what Brainful stores, who can see it, and how to have it deleted. There are no ads.",
    "privacy.guest": "When you play as a guest",
    "privacy.guest.local":
      "Your progress, stars, favorites and settings are kept in your browser's local storage, not on our server.",
    "privacy.guest.clear":
      "Clearing this site's data in your browser deletes them for good.",
    "privacy.guest.move":
      "When you sign in, your guest progress is moved to your account.",
    "privacy.account": "When you sign in",
    "privacy.account.id":
      "You sign in with Google or GitHub. Of that account we keep only its number: no email, no name, no picture. Google or GitHub knows that you signed in to Brainful.",
    "privacy.account.game":
      "We store your nickname and settings, and your game: the levels you solved or failed, your solutions, times, stars, purchases, favorites, and how many times you shared.",
    "privacy.account.levels":
      "We also store the levels you create, your plays of other players' levels, and the reports you send.",
    "privacy.account.stats":
      "From this we work out statistics, such as how many players there are and which levels are played or failed the most. The ones we show name nobody.",
    "privacy.account.copy":
      "Your browser keeps a copy of your progress, which signing out removes. A draft that was not fully saved can stay in the browser until your next visit.",
    "privacy.public": "What others can see",
    "privacy.public.boards":
      "Your nickname, stars and daily time on the leaderboards, and your stats, streak and badges on your player page. You can turn this off on your profile; it can take about a minute to disappear.",
    "privacy.public.levels":
      "The levels you publish, with your nickname, even when you are hidden from the leaderboards.",
    "privacy.cookies": "Cookies",
    "privacy.cookies.text":
      "Only signing in uses cookies: one keeps you signed in for up to 30 days after your last visit, and one lasts at most 10 minutes while you sign in. Guests get none.",
    "privacy.others": "Other services",
    "privacy.others.host":
      "Brainful runs on Cloudflare, which handles every request to the site, including your IP address. We use that address to limit too many requests at once and do not save it in our database.",
    "privacy.others.share":
      "The share buttons are plain links: WhatsApp, Telegram, X, Facebook or LinkedIn learns nothing until you click one.",
    "privacy.delete": "Deleting your data",
    "privacy.delete.text":
      "You can delete your drafts and take down your published levels yourself. To have your account and its data deleted, write to us. We do not have your email, so we will first ask you to show that the account is yours.",
    "privacy.contact": "Questions or requests:",
  },
  vi: {
    "privacy.title": "Quyền riêng tư",
    "privacy.updated": "Cập nhật lần cuối: 24/12/2026",
    "privacy.lead":
      "Trang này cho biết Brainful lưu gì, ai xem được và cách yêu cầu xóa. Brainful không có quảng cáo.",
    "privacy.guest": "Khi bạn chơi với tư cách khách",
    "privacy.guest.local":
      "Tiến độ, sao, màn yêu thích và cài đặt nằm trong bộ nhớ cục bộ của trình duyệt, không nằm trên máy chủ của chúng tôi.",
    "privacy.guest.clear":
      "Nếu bạn xóa dữ liệu của trang này trong trình duyệt, chúng sẽ mất hẳn.",
    "privacy.guest.move":
      "Khi bạn đăng nhập, tiến độ đã chơi với tư cách khách được chuyển vào tài khoản.",
    "privacy.account": "Khi bạn đăng nhập",
    "privacy.account.id":
      "Bạn đăng nhập bằng Google hoặc GitHub. Chúng tôi chỉ lưu mã số của tài khoản đó: không email, không tên, không ảnh. Google hoặc GitHub sẽ biết bạn đã đăng nhập vào Brainful.",
    "privacy.account.game":
      "Chúng tôi lưu biệt danh, cài đặt và quá trình chơi của bạn: các màn đã giải hoặc đã thua, lời giải, thời gian, sao, những thứ đã đổi, màn yêu thích và số lần chia sẻ.",
    "privacy.account.levels":
      "Chúng tôi cũng lưu các màn bạn tạo, các lượt bạn chơi màn của người khác và các báo cáo bạn gửi.",
    "privacy.account.stats":
      "Từ đó chúng tôi tính các số liệu thống kê, như có bao nhiêu người chơi, màn nào được chơi hay bị thua nhiều nhất. Số liệu được hiển thị không nêu tên ai.",
    "privacy.account.copy":
      "Trình duyệt giữ một bản sao tiến độ của bạn, bản này bị xóa khi bạn đăng xuất. Bản nháp chưa lưu xong có thể còn trong trình duyệt đến lần bạn ghé lại.",
    "privacy.public": "Những gì người khác thấy",
    "privacy.public.boards":
      "Biệt danh, số sao và thời gian giải câu đố trong ngày trên bảng xếp hạng; thống kê, chuỗi ngày và huy hiệu trên trang người chơi của bạn. Bạn có thể tắt phần này trong hồ sơ; có thể mất khoảng một phút để chúng biến mất.",
    "privacy.public.levels":
      "Các màn bạn đăng, kèm biệt danh của bạn, kể cả khi bạn đang ẩn khỏi bảng xếp hạng.",
    "privacy.cookies": "Cookie",
    "privacy.cookies.text":
      "Chỉ việc đăng nhập mới dùng cookie: một cookie giữ bạn đăng nhập tối đa 30 ngày kể từ lần ghé gần nhất, và một cookie tồn tại tối đa 10 phút trong lúc bạn đăng nhập. Khách thì không có cookie nào.",
    "privacy.others": "Các dịch vụ khác",
    "privacy.others.host":
      "Brainful chạy trên Cloudflare, nơi xử lý mọi yêu cầu gửi tới trang, bao gồm địa chỉ IP của bạn. Chúng tôi dùng địa chỉ này để chặn việc gửi quá nhiều yêu cầu cùng lúc và không lưu nó vào cơ sở dữ liệu.",
    "privacy.others.share":
      "Các nút chia sẻ chỉ là đường link: WhatsApp, Telegram, X, Facebook hay LinkedIn không biết gì cho đến khi bạn bấm vào.",
    "privacy.delete": "Xóa dữ liệu của bạn",
    "privacy.delete.text":
      "Bạn có thể tự xóa bản nháp và gỡ các màn đã đăng. Để xóa tài khoản cùng dữ liệu của nó, hãy viết cho chúng tôi. Vì không có email của bạn, chúng tôi sẽ nhờ bạn chứng minh đó là tài khoản của mình trước.",
    "privacy.contact": "Câu hỏi hoặc yêu cầu:",
  },
});

const PARTS: [part: string, points: string[]][] = [
  ["guest", ["local", "clear", "move"]],
  ["account", ["id", "game", "levels", "stats", "copy"]],
  ["public", ["boards", "levels"]],
  ["cookies", ["text"]],
  ["others", ["host", "share"]],
  ["delete", ["text"]],
];

/** /privacy: what is stored, who sees it, and how to have it deleted. */
export function Privacy() {
  const t = useT();
  return (
    <article class="page-body prose">
      <h1 class="page-title">{t("privacy.title")}</h1>
      <p>{t("privacy.lead")}</p>
      {PARTS.map(([part, points]) => (
        <section key={part} class="prose__part">
          <h2 class="section-title">{t(`privacy.${part}`)}</h2>
          {points.length === 1 ? (
            <p>{t(`privacy.${part}.${points[0]}`)}</p>
          ) : (
            <ul>
              {points.map((point) => (
                <li key={point}>{t(`privacy.${part}.${point}`)}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
      <p>
        {t("privacy.contact")}{" "}
        <a href="mailto:contact@coprimal.dev">contact@coprimal.dev</a>
      </p>
      <p class="note">{t("privacy.updated")}</p>
    </article>
  );
}
