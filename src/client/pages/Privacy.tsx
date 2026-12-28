import { addMessages, useT } from "../i18n";
import { TabTitle } from "../ui/TabTitle";
import "./prose.css";

// Says what the code does: a change to what is stored, shown or sent (the
// migrations, sign-in, cookies, localStorage) changes this page and its date.
addMessages({
  en: {
    "privacy.title": "Privacy",
    "privacy.updated": "Last updated: December 27, 2026",
    "privacy.lead":
      "This page says what Brainful stores, who can see it, and how to have it deleted. There are no ads.",
    "privacy.guest": "When you play as a guest",
    "privacy.guest.local":
      "Your progress, stars, favorites and settings are kept in your browser's local storage, not on our server. With or without an account, your browser can also keep a copy of the day's list of levels, which is the same for everyone and says nothing about you.",
    "privacy.guest.clear":
      "Clearing this site's data in your browser deletes them for good.",
    "privacy.guest.move":
      "When you sign in, your guest progress is moved to your account.",
    "privacy.account": "When you sign in",
    "privacy.account.id":
      "You sign in with Google or GitHub. Of that account we keep only its number: no email, no name, no picture. Google or GitHub knows that you signed in to Brainful.",
    "privacy.account.passkey":
      "If you add a passkey, we keep its public key, its ID, the name you give it, when you added it, and technical details such as how a browser reaches it. Your fingerprint, face or PIN never leaves your device.",
    "privacy.account.picture":
      "Your avatar is one of our animals or a picture you upload. Your browser shrinks the picture first, and we store only that small copy.",
    "privacy.account.game":
      "We store your nickname and settings, and your game: the levels you solved or failed, the doors you opened, your solutions, times, stars, purchases, favorites, and how many times you shared. For the IQ test: the puzzles you met, how each one went, your times and your scores.",
    "privacy.account.levels":
      "We also store the levels you create, your plays of other players' levels, and the reports you send.",
    "privacy.account.stats":
      "From this we work out statistics, such as how many players there are and which levels are played or failed the most. The ones we show name nobody.",
    "privacy.account.copy":
      "Your browser keeps a copy of your progress, which signing out removes. Your preferences, such as the language and the hidden timer, are kept only in the browser. A draft that was not fully saved can stay there too, and an IQ test answer that was not sent yet stays until the tab is closed.",
    "privacy.skill": "Which level comes next",
    "privacy.skill.what":
      "To offer you a level that suits you, your browser keeps a few things for each kind of puzzle: a number for how hard the next level should be, how many plays it rests on, the levels you left unsolved, and the one you are trying.",
    "privacy.skill.where":
      "This is the same for guests and signed-in players. It stays in this browser and is never sent to us, so signing out or deleting your account does not remove it. Clearing this site's data in your browser does.",
    "privacy.public": "What others can see",
    "privacy.public.boards":
      "Your nickname, avatar, stars, daily time, IQ test average and number of opened doors on the leaderboards, and your stats, streak and badges on your player page.",
    "privacy.public.anonymous":
      "You can be anonymous: turn it on in Settings. You keep your rank, but without your nickname and avatar, and your player page shows no stats. It can take about a minute.",
    "privacy.public.levels":
      "The levels you publish, with your nickname, even when you are anonymous on the leaderboards.",
    "privacy.visits": "Visit statistics",
    "privacy.visits.what":
      "When you come to Brainful from outside, we add one to that day's totals for: the site that sent you (only its address name, such as blog.example.com, never which page), the kind of browser, the kind of device, the country, and whether you are signed in. This includes guests.",
    "privacy.visits.plays":
      "For each kind of puzzle we add up how often it was started and solved, and how long it was played. For each of our own levels we add up how often it was started and solved, until your first solve. We also keep the last day we counted this for the level, and how many reports we counted that day.",
    "privacy.visits.difficulty":
      "From how often a level was started and solved, we work out how hard it is. We send that number, and how many starts we counted, to every browser. It says nothing about you.",
    "privacy.visits.votes":
      "When you tell us how hard a level is, after solving it or with the Feedback button, we add one to that level's total. We do not store who said it. The totals of a level are not deleted.",
    "privacy.visits.how":
      "The kind of browser and device come from what your browser sends with every request, and Cloudflare works out the country from your IP address. We store neither the IP address nor the browser's full description.",
    "privacy.visits.keep":
      "None of these totals are about one person: they hold no account and no ID, and we set no cookie for them. Apart from the two numbers per level named above, only we see them. The totals of a day are deleted after 13 months.",
    "privacy.cookies": "Cookies",
    "privacy.cookies.text":
      "Only signing in uses cookies: one keeps you signed in for up to 30 days after your last visit, and one lasts at most 10 minutes while you sign in with Google or GitHub or link one of them. Guests get none.",
    "privacy.others": "Other services",
    "privacy.others.host":
      "Brainful runs on Cloudflare, which handles every request to the site, including your IP address. We use that address to limit too many requests at once and do not save it in our database.",
    "privacy.others.share":
      "The share buttons are plain links: WhatsApp, Telegram, X, Facebook or LinkedIn learns nothing until you click one.",
    "privacy.delete": "Deleting your data",
    "privacy.delete.text":
      "You can delete your account yourself, in Settings under Security. Your account and its data are deleted at once and cannot be restored. A copy of your picture can stay in caches for up to an hour.",
    "privacy.delete.levels":
      "Levels you published stay playable without your name, and you can no longer take them down. Do that first if you do not want them to stay. Levels we removed are kept too, also without your name.",
    "privacy.delete.write":
      "If you can no longer sign in, write to us. We do not have your email, so we will first ask you to show that the account is yours.",
    "privacy.contact": "Questions or requests:",
  },
  vi: {
    "privacy.title": "Quyền riêng tư",
    "privacy.updated": "Cập nhật lần cuối: 27/12/2026",
    "privacy.lead":
      "Trang này cho biết Brainful lưu gì, ai xem được và cách yêu cầu xóa. Brainful không có quảng cáo.",
    "privacy.guest": "Khi bạn chơi với tư cách khách",
    "privacy.guest.local":
      "Tiến độ, sao, màn yêu thích và cài đặt nằm trong bộ nhớ cục bộ của trình duyệt, không nằm trên máy chủ của chúng tôi. Dù bạn có tài khoản hay không, trình duyệt cũng có thể giữ một bản sao danh sách màn chơi trong ngày; danh sách này giống nhau với mọi người và không cho biết gì về bạn.",
    "privacy.guest.clear":
      "Nếu bạn xóa dữ liệu của trang này trong trình duyệt, chúng sẽ mất hẳn.",
    "privacy.guest.move":
      "Khi bạn đăng nhập, tiến độ đã chơi với tư cách khách được chuyển vào tài khoản.",
    "privacy.account": "Khi bạn đăng nhập",
    "privacy.account.id":
      "Bạn đăng nhập bằng Google hoặc GitHub. Chúng tôi chỉ lưu mã số của tài khoản đó: không email, không tên, không ảnh. Google hoặc GitHub sẽ biết bạn đã đăng nhập vào Brainful.",
    "privacy.account.passkey":
      "Nếu bạn thêm passkey, chúng tôi lưu khóa công khai, mã số, tên bạn đặt cho nó, lúc bạn thêm nó và vài chi tiết kỹ thuật như cách trình duyệt kết nối với nó. Vân tay, khuôn mặt hay mã PIN của bạn không bao giờ rời khỏi thiết bị.",
    "privacy.account.picture":
      "Ảnh đại diện là một con vật có sẵn hoặc ảnh bạn tải lên. Trình duyệt thu nhỏ ảnh trước, và chúng tôi chỉ lưu bản nhỏ đó.",
    "privacy.account.game":
      "Chúng tôi lưu biệt danh, cài đặt và quá trình chơi của bạn: các màn đã giải hoặc đã thua, các cửa đã mở, lời giải, thời gian, sao, những thứ đã đổi, màn yêu thích và số lần chia sẻ. Với bài kiểm tra IQ: các câu đố bạn đã gặp, kết quả từng câu, thời gian và điểm.",
    "privacy.account.levels":
      "Chúng tôi cũng lưu các màn bạn tạo, các lượt bạn chơi màn của người khác và các báo cáo bạn gửi.",
    "privacy.account.stats":
      "Từ đó chúng tôi tính các số liệu thống kê, như có bao nhiêu người chơi, màn nào được chơi hay bị thua nhiều nhất. Số liệu được hiển thị không nêu tên ai.",
    "privacy.account.copy":
      "Trình duyệt giữ một bản sao tiến độ của bạn, bản này bị xóa khi bạn đăng xuất. Các tùy chọn như ngôn ngữ hay ẩn đồng hồ chỉ nằm trong trình duyệt. Bản nháp chưa lưu xong cũng có thể còn ở đó, còn câu trả lời của bài kiểm tra IQ chưa gửi được thì nằm lại cho đến khi bạn đóng thẻ trình duyệt.",
    "privacy.skill": "Màn tiếp theo được chọn thế nào",
    "privacy.skill.what":
      "Để mời bạn chơi màn vừa sức, trình duyệt lưu vài thông tin cho mỗi loại câu đố: một con số cho biết màn tiếp theo nên khó đến mức nào, số lượt chơi đã dùng để tính con số đó, các màn bạn bỏ dở và màn bạn đang chơi.",
    "privacy.skill.where":
      "Khách và người đã đăng nhập đều như nhau. Các thông tin này chỉ nằm trong trình duyệt này và không bao giờ được gửi cho chúng tôi, nên đăng xuất hay xóa tài khoản không làm chúng mất đi. Muốn xóa, bạn hãy xóa dữ liệu của trang này trong trình duyệt.",
    "privacy.public": "Những gì người khác thấy",
    "privacy.public.boards":
      "Biệt danh, ảnh đại diện, số sao, thời gian giải câu đố trong ngày, điểm trung bình bài kiểm tra IQ và số cửa đã mở trên bảng xếp hạng; thống kê, chuỗi ngày và huy hiệu trên trang người chơi của bạn.",
    "privacy.public.anonymous":
      "Bạn có thể ẩn danh trong Cài đặt. Bạn vẫn giữ thứ hạng nhưng không hiện biệt danh và ảnh đại diện, và trang người chơi của bạn không hiện thống kê. Có thể mất khoảng một phút.",
    "privacy.public.levels":
      "Các màn bạn đăng, kèm biệt danh của bạn, kể cả khi bạn ẩn danh trên bảng xếp hạng.",
    "privacy.visits": "Thống kê truy cập",
    "privacy.visits.what":
      "Khi bạn vào Brainful từ bên ngoài, chúng tôi cộng thêm một vào tổng của ngày hôm đó cho: trang đã dẫn bạn tới (chỉ tên miền, kể cả tên miền phụ, ví dụ blog.example.com, không lưu trang cụ thể), loại trình duyệt, loại thiết bị, quốc gia, và bạn có đang đăng nhập hay không. Khách cũng được tính.",
    "privacy.visits.plays":
      "Với mỗi loại câu đố, chúng tôi cộng dồn số lần bắt đầu, số lần giải xong và thời gian chơi. Với mỗi màn do chúng tôi làm, chúng tôi cộng dồn số lần bắt đầu và giải xong, cho đến khi bạn giải được màn đó lần đầu. Chúng tôi cũng lưu ngày gần nhất có lượt chơi được tính cho màn đó và số lượt báo về được tính trong ngày ấy.",
    "privacy.visits.difficulty":
      "Từ số lần một màn được bắt đầu và giải xong, chúng tôi tính ra màn đó khó đến mức nào. Con số này, cùng số lần bắt đầu đã đếm, được gửi tới mọi trình duyệt. Chúng không cho biết gì về bạn.",
    "privacy.visits.votes":
      "Khi bạn cho biết một màn khó hay dễ, sau khi giải xong hoặc qua nút Góp ý, chúng tôi cộng thêm một vào tổng của màn đó, không lưu ai đã trả lời. Các tổng của từng màn không bị xóa.",
    "privacy.visits.how":
      "Loại trình duyệt và thiết bị được suy ra từ thông tin trình duyệt gửi kèm mọi yêu cầu, còn Cloudflare suy ra quốc gia từ địa chỉ IP. Chúng tôi không lưu địa chỉ IP, cũng không lưu nguyên văn thông tin trình duyệt.",
    "privacy.visits.keep":
      "Không có tổng nào là của riêng một người: chúng không gắn với tài khoản hay mã định danh nào, và chúng tôi không đặt cookie để đếm. Ngoài hai con số của mỗi màn nêu trên, chỉ chúng tôi xem được các tổng này. Các tổng theo ngày bị xóa sau 13 tháng.",
    "privacy.cookies": "Cookie",
    "privacy.cookies.text":
      "Chỉ việc đăng nhập mới dùng cookie: một cookie giữ bạn đăng nhập tối đa 30 ngày kể từ lần ghé gần nhất, và một cookie tồn tại tối đa 10 phút trong lúc bạn đăng nhập hoặc liên kết bằng Google hay GitHub. Khách thì không có cookie nào.",
    "privacy.others": "Các dịch vụ khác",
    "privacy.others.host":
      "Brainful chạy trên Cloudflare, nơi xử lý mọi yêu cầu gửi tới trang, bao gồm địa chỉ IP của bạn. Chúng tôi dùng địa chỉ này để chặn việc gửi quá nhiều yêu cầu cùng lúc và không lưu nó vào cơ sở dữ liệu.",
    "privacy.others.share":
      "Các nút chia sẻ chỉ là đường link: WhatsApp, Telegram, X, Facebook hay LinkedIn không biết gì cho đến khi bạn bấm vào.",
    "privacy.delete": "Xóa dữ liệu của bạn",
    "privacy.delete.text":
      "Bạn có thể tự xóa tài khoản trong Cài đặt, phần Bảo mật. Tài khoản cùng dữ liệu bị xóa ngay và không thể khôi phục. Bản sao ảnh của bạn có thể còn trong bộ nhớ đệm tối đa một giờ.",
    "privacy.delete.levels":
      "Các màn bạn đã đăng vẫn chơi được nhưng không còn tên bạn, và bạn không gỡ chúng được nữa. Nếu không muốn giữ, hãy gỡ chúng trước khi xóa tài khoản. Các màn chúng tôi đã gỡ cũng được giữ lại, không còn tên bạn.",
    "privacy.delete.write":
      "Nếu không đăng nhập được nữa, hãy viết cho chúng tôi. Vì không có email của bạn, chúng tôi sẽ nhờ bạn chứng minh đó là tài khoản của mình trước.",
    "privacy.contact": "Câu hỏi hoặc yêu cầu:",
  },
});

const PARTS: [part: string, points: string[]][] = [
  ["guest", ["local", "clear", "move"]],
  ["account", ["id", "passkey", "picture", "game", "levels", "stats", "copy"]],
  ["skill", ["what", "where"]],
  ["public", ["boards", "anonymous", "levels"]],
  ["visits", ["what", "plays", "difficulty", "votes", "how", "keep"]],
  ["cookies", ["text"]],
  ["others", ["host", "share"]],
  ["delete", ["text", "levels", "write"]],
];

/** /privacy: what is stored, who sees it, and how to have it deleted. */
export function Privacy() {
  const t = useT();
  return (
    <article class="page-body prose">
      <TabTitle text={t("privacy.title")} />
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
