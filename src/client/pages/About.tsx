import { addMessages, useT } from "../i18n";
import { TabTitle } from "../ui/TabTitle";
import "./prose.css";

addMessages({
  en: {
    "about.title": "About Brainful",
    "about.lead":
      "Brainful is a collection of little logic puzzles for your browser, made to be played one calm minute at a time.",
    "about.play": "What you can do here",
    "about.play.types":
      "Play many kinds of puzzles in three difficulties. Each one explains its rules with a short demo.",
    "about.play.daily":
      "Come back for the Puzzle of the Day, the daily three, and the puzzles of the week and the month.",
    "about.play.stars":
      "Collect stars, streaks and badges, and spend your stars on hints and board themes.",
    "about.play.create":
      "Make your own levels, publish them, and play what others made.",
    "about.free": "Free, with or without an account",
    "about.free.text":
      "There are no ads, and stars cannot be bought with money. You can play as a guest right away. An account keeps your progress on every device, puts you on the leaderboards and lets you create levels.",
    "about.privacyLink": "What we store, and what we do not",
    "about.who": "Who makes it",
    "about.who.text": "Brainful is made by Coprimal.",
    "about.who.contact": "Ideas, questions or a problem? Write to",
  },
  vi: {
    "about.title": "Giới thiệu Brainful",
    "about.lead":
      "Brainful là bộ sưu tập các câu đố logic nho nhỏ chơi ngay trên trình duyệt, để bạn thư thả giải từng câu một.",
    "about.play": "Ở đây có gì",
    "about.play.types":
      "Nhiều loại câu đố với ba độ khó. Loại nào cũng có phần minh họa ngắn để giải thích luật chơi.",
    "about.play.daily":
      "Mỗi ngày có Câu đố trong ngày và bộ ba câu đố, thêm câu đố của tuần và của tháng.",
    "about.play.stars":
      "Gom sao, giữ chuỗi ngày, nhận huy hiệu, rồi dùng sao để đổi gợi ý và chủ đề bàn chơi.",
    "about.play.create":
      "Tự tạo màn chơi, đăng lên cho mọi người và chơi màn của người khác.",
    "about.free": "Miễn phí, có tài khoản hay không đều được",
    "about.free.text":
      "Không có quảng cáo, và không thể mua sao bằng tiền. Bạn có thể chơi ngay với tư cách khách. Có tài khoản thì tiến độ theo bạn trên mọi thiết bị, bạn có tên trên bảng xếp hạng và được tạo màn chơi.",
    "about.privacyLink": "Chúng tôi lưu gì và không lưu gì",
    "about.who": "Ai làm ra Brainful",
    "about.who.text": "Brainful là sản phẩm của Coprimal.",
    "about.who.contact": "Bạn có ý tưởng, câu hỏi hay gặp lỗi? Hãy viết cho",
  },
});

const PLAY = ["types", "daily", "stars", "create"];

/** /about: what the site is and who makes it. */
export function About() {
  const t = useT();
  return (
    <article class="page-body prose">
      <TabTitle text={t("footer.about")} />
      <h1 class="page-title">{t("about.title")}</h1>
      <p>{t("about.lead")}</p>
      <section class="prose__part">
        <h2 class="section-title">{t("about.play")}</h2>
        <ul>
          {PLAY.map((key) => (
            <li key={key}>{t(`about.play.${key}`)}</li>
          ))}
        </ul>
      </section>
      <section class="prose__part">
        <h2 class="section-title">{t("about.free")}</h2>
        <p>{t("about.free.text")}</p>
        <p>
          <a href="/privacy">{t("about.privacyLink")}</a>
        </p>
      </section>
      <section class="prose__part">
        <h2 class="section-title">{t("about.who")}</h2>
        <p>
          {t("about.who.text")}{" "}
          <a href="https://coprimal.dev" target="_blank" rel="noopener">
            coprimal.dev
          </a>
        </p>
        <p>
          {t("about.who.contact")}{" "}
          <a href="mailto:contact@coprimal.dev">contact@coprimal.dev</a>
        </p>
      </section>
    </article>
  );
}
