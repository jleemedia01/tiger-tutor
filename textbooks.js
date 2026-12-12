// 타이거튜터 교과서별 단원 목록 (2022 개정 중학교 영어 1·2, 2026년 사용 교과서)
// 단원명·의사소통 기능·언어 형식 '이름'만 공개 목차/학습자료에서 정리했고, 교과서 본문·대화문은 옮기지 않았다.
// est:true = 그 단원의 문법(또는 기능)을 공개자료로 확인하지 못해 학년 일반 진도로 채운 것 → 선생님 페이지에서 고칠 수 있다.
// 중3은 지금(2026년) 쓰는 2015 개정 교과서를 넣었다. 2022 개정 중3 교과서는 2027년 3월부터 쓰이며 단원 정보가 공개되면 추가한다.
(function () {
  const U = (name, func, grammar, est) => ({ name, func, grammar, est: !!est });
  // 학년 일반 진도 (확인 못 한 단원에 씀)
  const G1 = ["be동사 / 일반동사 현재", "현재진행형 / 조동사 can·will", "과거시제 / 명령문", "to부정사 (명사적 용법) / 접속사 when",
    "동명사 / 감각동사 + 형용사", "비교급 / 최상급", "접속사 that / 감탄문", "수여동사 / to부정사 (부사적 용법)"];
  const G3 = ["관계대명사 what / 현재완료진행형", "명사를 꾸미는 분사 / 관계대명사의 계속적 용법", "과거완료 / 간접의문문", "분사구문 / It ~ that 강조구문",
    "가정법 과거 / so that ~ can", "the + 비교급, the + 비교급 / not only A but also B", "관계부사 / 접속사 although", "조동사 + have p.p. / 간접화법"];
  window.TT_TEXTBOOKS = {
    // ───────── 중1 ─────────
    "m1-ybm-park": { name: "YBM (박준언)", grade: 1, units: [
      U("1. All about Me", "개인 정보 묻고 답하기 / 좋아하는 것 묻고 답하기", "be동사 / 일반동사 현재"),
      U("2. Have Fun at School", "행동 묘사하기 / 능력 유무 묻고 답하기", "현재진행형 / 조동사 will·can"),
      U("3. The Magic of Manners", "허가 여부 묻고 답하기 / 금지하기", "be동사 과거 / 명령문"),
      U("4. Home Sweet Home", "도움 요청하기 / 감사 표현하기", "to부정사 (명사적 용법) / 접속사 when"),
      U("5. Food Around the World", "제안·권유하고 답하기 / 의도 표현하기", "비교급 / 감각동사 + 형용사"),
      U("6. Click, Connect, and Communicate", "기분·상태 표현하기 / 기쁨·유감 표현하기", "동명사 / 수여동사"),
      U("7. Think Green, Live Green", "바람 표현하기 / 동의하기", "접속사 that / 감탄문"),
      U("8. A Journey with Arts", "", "최상급 / 과거진행형", true)] },
    "m1-ybm-kim": { name: "YBM (김은형)", grade: 1, units: [
      "All About Me", "Think Wise, Stay Safe", "Wonderful Stories from School", "Make a Difference in Our Community",
      "Love Yourself, Live Your Life", "A Smart Digital Life", "Colorful Cultures Around the World", "Go Green, Save the Earth"
    ].map((t, i) => U(`${i + 1}. ${t}`, "", G1[i], true)) },
    "m1-ne-kim": { name: "능률 (김기택)", grade: 1, units: [
      "About You and Me", "A Delicious World", "My Bright Future", "Be Safe Everywhere",
      "Enjoying Art", "Amazing Korea", "Save Earth, Save Us", "Dive into Stories"
    ].map((t, i) => U(`${i + 1}. ${t}`, "", G1[i], true)) },
    "m1-donga-yoon": { name: "동아 (윤정미)", grade: 1, units: [
      "Happy Together", "Eat, Play, and Live Well!", "Let's Be Positive", "The Joy of Traveling",
      "Think like Sherlock Holmes!", "Good for the Earth, Good for Us", "Find Your Dream", "Be Smart Online"
    ].map((t, i) => U(`${i + 1}. ${t}`, "", G1[i], true)) },
    "m1-donga-lee": { name: "동아 (이병민)", grade: 1, units: [
      "New School, New Friends", "Be Healthy, Be Happy", "When I Grow Up", "Living Together",
      "Have a Special Day!", "Taste the World", "Think Big, Be Creative!", "Winter Is Coming!"
    ].map((t, i) => U(`${i + 1}. ${t}`, "", G1[i], true)) },
    "m1-mirae-moon": { name: "미래엔 (문영인)", grade: 1, units: [
      "Are You Ready?", "My Happy Life", "Be Open to Differences", "Let's Travel Together!",
      "Think Green, Live Green", "Dear Future Me", "You Know What?"
    ].map((t, i) => U(`${i + 1}. ${t}`, "", G1[i], true)) },
    "m1-visang-hwang": { name: "비상 (황종배)", grade: 1, units: [
      U("1. Ready for a New Start", "소개하고 답하기", "be동사 / 일반동사 현재"),
      U("2. Happy with My Family", "습관이나 일과 말하기", "There is/are"),
      U("3. Love All Life", "생김새 묻고 답하기", "be동사의 과거형 / 일반동사의 과거형"),
      U("4. Everyday Art", "물건 사기 / 규칙 알려 주기", "목적어가 두 개인 동사 (수여동사)"),
      U("5. Meet the New World", "관심 표현하기", "동명사"),
      U("6. Walk Around the World", "길 묻고 답하기", "접속사 when"),
      U("7. Greener, Greater", "걱정 표현하기", "명사처럼 쓰이는 to부정사"),
      U("8. For a Better Tomorrow", "도움 요청하고 답하기", "부사처럼 쓰이는 to부정사")] },
    "m1-jihak-song": { name: "지학 (송미정)", grade: 1, units: [
      "New Start, New Friends", "Play, Learn, and Grow Together", "What's on Our Plate?", "Happy Together",
      "Enjoy Every Corner of Korea", "Green Heroes", "Amazing Animals", "When We Grow Up"
    ].map((t, i) => U(`${i + 1}. ${t}`, "", G1[i], true)) },
    "m1-chunjae-so": { name: "천재 (소영순)", grade: 1, units: [
      U("1. New Start, New Friends", "", "be동사 / 일반동사"),
      U("2. Happy School Days", "", "현재진행형 / 조동사 will"),
      U("3. Together with Animals", "", "의문사 / to부정사의 명사적 쓰임"),
      U("4. My Delicious Summer Trip", "", "과거형 / 동명사"),
      U("5. Share Your Joys and Worries", "", "비교급 / 최상급"),
      U("6. Heroes in Nature", "", "to부정사의 부사적 쓰임 / 접속사 that"),
      U("7. Love for Art", "", "4형식 동사 (수여동사) / 접속사 when")] },
    "m1-chunjae-lee": { name: "천재 (이상기)", grade: 1, units: [
      "Finding Me", "I Love My School", "Let's Go Green!", "Words of Wisdom",
      "Walk into Korea", "The Beauty of Art", "Tasty World", "Living Together"
    ].map((t, i) => U(`${i + 1}. ${t}`, "", G1[i], true)) },

    // ───────── 중2 ─────────
    "m2-ybm-park": { name: "YBM (박준언)", grade: 2, units: [
      U("1. Know Me, Know You", "좋아하는 것 표현하기 / 인물(성격) 묘사하기", "최상급 / to부정사의 형용사적 용법"),
      U("2. Healthy Bodies, Healthy Minds", "습관과 일과 묘사하기 / 충고하기", "접속사 if / 사역동사 + 목적어 + 동사원형"),
      U("3. Meet the World", "계획 말하기 / 상기시키기", "주격 관계대명사 / 의문사 + to부정사"),
      U("4. Data in Everyday Life", "궁금증 표현하기 / 놀람 표현하기", "비교급 강조 / 수동태"),
      U("5. Find My Dream", "관심 표현하기 / 기원하기", "It + for 목적어 + to부정사 / 명령문, and·or"),
      U("6. Only One Earth", "알고 있음 표현하기 / 이해 상태 나타내기", "현재완료 / 접속사 although"),
      U("7. A Better Community", "의무 표현하기 / 공감 표현하기", "want·ask·advise + 목적어 + to부정사 / 목적격 관계대명사"),
      U("8. Think in New Ways!", "감탄하기 / 확실성 정도 표현하기", "as ~ as / so ~ that")] },
    "m2-ybm-kim": { name: "YBM (김은형)", grade: 2, units: [
      U("1. Our Day, Our Story", "빈도 묻고 답하기 / 소망·바람 표현하기", "접속사 that / to부정사의 형용사적 용법"),
      U("2. All About My Plate", "경험 묻고 답하기 / 제안하기", "현재완료 / 비교급 강조"),
      U("3. Click Smart for a Safe Digital Life", "알고 있는지 묻기 / 필요성 표현하기", "주격 관계대명사"),
      U("4. Journey Through Korean Culture", "선호 표현하기 / 희망·기대 표현하기", "접속사 before·after / 수동태"),
      U("5. Better Words, Better Worlds", "문제의 원인 묻기 / 도움 제안하기", "사역동사 / 목적격 관계대명사"),
      U("6. Beyond the Earth", "놀람 표현하기 / 가능성 표현하기", "접속사 if / It ~ to부정사"),
      U("7. Together for a Greener Tomorrow", "의도 표현하기 / 방법 표현하기", "분사 / 의문사 + to부정사"),
      U("8. From Mysteries to Imagination", "궁금증 표현하기 / 알고 있는지 묻기", "간접의문문 / 지각동사")] },
    "m2-ne-kim": { name: "능률 (김기택)", grade: 2, units: [
      U("1. Together with Friends", "계획 묻고 답하기 / 약속 정하기", "수여동사 / 주격 관계대명사"),
      U("2. The Joy of Helping", "도움 제안하기 / 감사 표현하고 답하기", "현재완료 / 비교급·최상급"),
      U("3. Happy School Days", "희망·기대 표현하기 / 가능성 정도 표현하기", "명사를 꾸며 주는 to부정사 / 접속사 if"),
      U("4. Always Stay Healthy", "상태 묻기 / 상기시키기", "수동태"),
      U("5. We're All Special", "능력 표현하기 / 확신 표현하기", "to부정사를 목적격 보어로 쓰는 동사 / 접속사 that"),
      U("6. Let's Travel!", "바람·소망 표현하기 / 기원하기", "지각동사 / 간접의문문"),
      U("7. Buy, Sell, Share", "선호하는 것 묻고 답하기 / 추천 요청하기", "사역동사 / 동등비교 (as ~ as)"),
      U("8. Technology All Around Us", "알고 있는지 묻고 답하기 / 놀람 표현하기", "가주어·진주어 / 의문사 + to부정사")] },
    "m2-donga-yoon": { name: "동아 (윤정미)", grade: 2, units: [
      U("1. The Future Is in Our Hands", "", "to부정사 / 수동태", true),
      U("2. How Teens Talk Now", "", "현재완료 / 접속사 if", true),
      U("3. What a Great Idea!", "", "주격 관계대명사 / 동사 + 목적어 + to부정사", true),
      U("4. Are You Money Smart?", "", "목적격 관계대명사 / 사역동사", true),
      U("5. The City as a Canvas", "", "지각동사 / 가주어 it", true),
      U("6. The Greatest Love for All", "", "간접의문문 / so ~ that", true),
      U("7. Let's Enjoy Festivals", "", "의문사 + to부정사 / 비교 표현", true),
      U("8. Time Travel", "", "분사 / 접속사 although", true)] },
    "m2-donga-lee": { name: "동아 (이병민)", grade: 2, units: [
      U("1. Kick Off the New Year", "선호 말하기 / 제안하기", "to부정사의 형용사적 용법 / 최상급"),
      U("2. What's Your Story?", "추천 요청하기 / 만족하는 점 말하기", "접속사 if / 수동태"),
      U("3. Hide and Seek", "외모 묘사하기 / 성격 묘사하기", "주격 관계대명사 / 5형식 동사"),
      U("4. New Places and Friends", "길 묻고 답하기 / 소요 시간 말하기", "현재완료 / ask·tell·want + 목적어 + to부정사"),
      U("5. Love, Act, Save!", "방법 묻기 / 상기시키기", "가주어·진주어 / the + 비교급, the + 비교급"),
      U("6. Growing Teens", "빈도 묻고 답하기 / 강조하기", "each·every + 단수동사 / 지각동사"),
      U("7. Wonders in Words", "반복 요청하기 / 설명 요청하기", "목적격 관계대명사 / 접속사 although"),
      U("8. Festival Fun", "경험 묻기 / 기대 표현하기", "의문사 + to부정사 / so ~ that")] },
    "m2-mirae-moon": { name: "미래엔 (문영인)", grade: 2, units: [
      U("1. Your Answers Here", "조언 구하고 답하기 / 기원하기", "주격 관계대명사 / -thing + 형용사"),
      U("2. Let's Taste the World", "사실 확인하기 / 정보 수정하기", "목적격 관계대명사 / 목적을 나타내는 to부정사"),
      U("3. An Eye for Art", "선호 묻고 답하기 / 이유 묻고 답하기", "수동태 / 접속사 if"),
      U("4. Healthy, Smart Life", "허락 구하기 / 당부하기", "ask·want·tell·advise + 목적어 + to부정사 / It ~ to부정사"),
      U("5. Discover Korea", "경험 묻고 답하기 / 소감 묻고 답하기", "형용사 역할을 하는 to부정사 / 현재완료"),
      U("6. Ready, Set, Go!", "능력 여부 묻기 / 절차 말하기", "지각동사 / 사역동사"),
      U("7. Amazing Animals", "외모 묘사하기 / 정보 요청하기", "명사를 꾸미는 분사"),
      U("8. Clever Spending", "불만 표현하기 / 요청하기", "간접의문문 / 의문사 + to부정사")] },
    "m2-visang-hwang": { name: "비상 (황종배)", grade: 2, units: [
      U("1. Inside My World", "가장 좋아하는 것 묻고 답하기 / 만족하는지 묻기", "최상급 / 동사 + 목적어 + 형용사"),
      U("2. All in It Together", "증상이나 상태 묻고 답하기 / 충고하기", "주격 관계대명사 / 동사 + 목적어 + to부정사"),
      U("3. That's Creative!", "물건의 용도 묻고 답하기 / 계획 말하기", "현재완료 / 수동태"),
      U("4. Hard Times, Big Wins", "격려하기 / 알고 있는지 묻고 답하기", "사역동사 / 형용사로 쓰이는 to부정사"),
      U("5. Finding the Best in Life", "기대하는 일 표현하기 / 추천 요청하고 답하기", "원급 비교 / 목적격 관계대명사"),
      U("6. How Things Work", "의무 표현하기 / 궁금증 표현하기", "접속사 if / 지각동사"),
      U("7. A Taste of the World", "경험한 일 묻고 답하기 / 음식 권하고 답하기", "so ~ that / 가주어 it"),
      U("8. New Challenges Ahead", "해야 할 일 알려 주기 / 허가 요청하고 답하기", "not only ~ but also / 간접의문문")] },
    "m2-jihak-song": { name: "지학 (송미정)", grade: 2, units: [
      U("1. My Favorite Things", "관심 있는 것 말하기 / 기대 표현하기", "동사 + 목적어 + 형용사 / to부정사의 형용사적 용법"),
      U("2. Stay Safe", "일어난 일 묻고 답하기 / 당부하기", "접속사 if / 주격 관계대명사"),
      U("3. Unique Festivals Around the World", "경험 묻고 답하기 / 날씨 묻고 답하기", "현재완료 / 수여동사"),
      U("4. Robots Are Coming!", "기능 묻고 답하기 / 의견 묻고 답하기", "사역동사 + 목적어 + 동사원형 / 형용사 + that절"),
      U("5. Hit the Road", "추천 부탁하기 / 길 묻고 답하기", "지각동사 + 목적어 + 현재분사 / 목적격 관계대명사"),
      U("6. The Curious Garden", "부탁하기 / 수락하기·거절하기", "수동태 / 동사 + 목적어 + to부정사"),
      U("7. The Beauty of Buildings", "외양 묘사하기 / 추가 정보 요청하기", "접속사 while / not only ~ but also"),
      U("8. Let's Find a Solution!", "걱정 묘사하기 / 확신 표현하기", "접속사 since / 간접의문문")] },
    "m2-chunjae-so": { name: "천재 (소영순)", grade: 2, units: [
      U("1. New Year, New Me", "의도 표현하기 / 격려하기", "접속사 if / 의문사 + to부정사"),
      U("2. The Journey with My Family", "허가 요청하기 / 시간 말하기", "to부정사 (형용사적 용법) / 주격 관계대명사"),
      U("3. New Ideas Bring Big Changes", "설명 요청하기 / 확실성 정도 표현하기", "수동태 / 접속사 although"),
      U("4. Open the Doors to the World", "반복 요청하기 / 장소 묘사하기", "현재완료 / so ~ that"),
      U("5. From Your Interest to Future Jobs", "선호 표현하기 / 동의하기와 이의 제기하기", "make·keep + 목적어 + 형용사 / 간접의문문"),
      U("6. Use Smart, Live Safe", "열거하기 / 상기시키기", "see·hear·feel + 목적어 + -ing / want·tell·ask + 목적어 + to부정사"),
      U("7. Natural Wonders", "놀람 표현하기 / 알거나 모름 표현하기", "make·have·let + 목적어 + 동사원형 / It ~ to부정사"),
      U("8. The Magic of Giving", "도움 제안하기 / 감사 표현하기", "-thing + 형용사 / 목적격 관계대명사")] },
    "m2-chunjae-lee": { name: "천재 (이상기)", grade: 2, units: [
      U("1. Enjoy Your Days", "여가 활동 묻기 / 빈도 묻기", "수여동사 / -thing + 형용사"),
      U("2. Living Healthy", "걱정 표현하기 / 당부하기", "접속사 because / 의문사 + to부정사"),
      U("3. The World of Sports", "약속 정하기 / 거절하기", "현재완료 / to부정사의 형용사적 용법"),
      U("4. Animal Wonders", "궁금증 표현하기 / 놀람 표현하기", "최상급 / 동사 + 목적어 + to부정사"),
      U("5. Be a Detective!", "묘사하기 / 유감 표현하기", "주격 관계대명사 / 지각동사"),
      U("6. Discovering Heroes", "관심 말하기 / 기원하기", "수동태 / so ~ that"),
      U("7. Be a Smart Shopper", "가격 묻기 / 추천 요청하기", "목적격 관계대명사 / 수량 형용사"),
      U("8. Explore the Night Sky", "알고 있는지 묻기 / 기대 표현하기", "접속사 if / 가주어 it")] },
    // ───────── 중3 (2015 개정, 지금 중3이 쓰는 교과서 · 2027년 3월부터 2022 개정 새 교과서로 바뀜) ─────────
    "m3-kumsung-choi": { name: "금성 (최인철)", grade: 3, units: [
      U("1. Don't Judge a Book by Its Cover", "동의나 이의 여부 묻기 / 만족이나 불만족 묻기", "사역동사 / 동명사의 관용적 표현"),
      U("2. Waste Not, Want Not", "충고하기 / 방법 묻기", "the + 비교급, the + 비교급 / It ~ for[of] + 목적격 + to부정사"),
      U("3. All You Need Is Love", "도움 제안하기 / 바람·소원 표현하기", "not only A but also B / I wish + 가정법 과거"),
      U("4. What a Wonderful World!", "의도 표현하기 / 경험 말하기", "과거완료 / 동등 비교 (as ~ as)"),
      U("5. Don't Worry, Be Happy!", "안심시키기 / 의견 표현하기", "결과를 나타내는 접속사 (so ~ that) / 지각동사의 목적격 보어"),
      U("6. Interesting Facts About Nature", "궁금증 표현하기 / 설명 요청하기", "It is ~ that 강조구문 / 분사구문"),
      U("7. Careers Day", "선호 표현하기 / 의견 묻기", "난이 형용사 + to부정사 / So + 동사 + 주어"),
      U("8. What People Live By", "비난 수용 및 거부하기 / 의무 표현하기", "접속사 whether / It's time + 가정법 과거")] },
    "m3-ne-kimsg": { name: "능률 (김성곤)", grade: 3, units: [
      U("1. A Life Full of Experiences", "바람에 대해 묻고 답하기 / 만족이나 불만족 묻기", "현재완료진행형 / 관계대명사 what"),
      U("2. Take Care of Yourself", "알고 있는지 묻기 / 놀람 표현하기", "관계대명사의 계속적 용법 / 명사를 뒤에서 꾸미는 분사"),
      U("3. Always Aware, Always Prepared", "궁금증 표현하기", "과거완료 / 이유의 접속사 since"),
      U("4. My Roles in Society", "", "접속사 if (~인지) / 조동사가 있는 수동태"),
      U("5. Environmental Innovations", "", "It ~ for + 목적격 + to부정사 / 관계부사 where"),
      U("6. Take Part in the Economy", "", "the + 비교급, the + 비교급 / 분사구문"),
      U("7. Future Changes through Technology", "", "가정법 과거 / 조동사 have p.p.", true),
      U("8. Which Is the Best Way?", "", "간접의문문 / so that ~ can", true)] },
    "m3-ne-yang": { name: "능률 (양현권)", grade: 3, units: [
      "How Are You Getting Along?", "Foods from Around the World", "What Makes Us Shop?", "We Are Global Villagers",
      "Science in Sports", "Make Your Ideas Blossom", "Enjoy Arts and Crafts"
    ].map((t, i) => i === 1 ? U(`2. ${t}`, "", "It ~ that 강조구문 / 주어 + 동사 + 목적어 + 목적격 보어") : U(`${i + 1}. ${t}`, "", G3[i], true)) },
    "m3-donga-yoon": { name: "동아 (윤정미)", grade: 3, units: [
      "Follow Your Dream", "Food for the Heart", "Stories of English Words and Expressions", "Be a Smart Spender",
      "The Team Behind the Team", "Stories for All Time", "Technology in Our Lives", "The Joseon Dynasty Through Paintings"
    ].map((t, i) => U(`${i + 1}. ${t}`, "", G3[i], true)) },
    "m3-donga-lee": { name: "동아 (이병민)", grade: 3, units: [
      "I Can't, but We Can", "Go Green", "Heal the World", "Open a Book, Open Your Mind",
      "Believe in Yourself", "Make the World Beautiful", "Feel the Wonder", "Up to You"
    ].map((t, i) => U(`${i + 1}. ${t}`, "", G3[i], true)) },
    "m3-mirae-choi": { name: "미래엔 (최연희)", grade: 3, units: [
      U("1. Young Enough to Change the World", "의향 말하기 / 도움 제안하기", "관계대명사 what / 접속사 although"),
      U("2. Timeless Tales of Gods and Heroes", "이유 묻기 / 허락 요청하기", "It ~ that[who] 강조구문 / 관계대명사의 계속적 용법"),
      U("3. Plants That Feed Us", "안부 묻고 답하기 / 조언 구하기", "'관계대명사 + be동사' 생략 / 강조의 do"),
      U("4. This Is Korea", "궁금한 것 묻고 답하기 / 설명 요청하기", "과거완료 / 간접의문문"),
      U("5. A Journey into Your Mind", "걱정하기 / 의무 부인하기", "분사구문 / not only A but also B"),
      U("6. Find Your Passion", "불만족 표현하기 / 다짐 말하기", "관계부사 / 접속부사 however·thus"),
      U("7. Wit and Wisdom", "이해 확인하기 / 바람·소원 표현하기", "소유격 관계대명사 whose / 가정법 과거")] },
    "m3-visang-kim": { name: "비상 (김진완)", grade: 3, units: [
      U("1. The Art of Communication", "화가 난 감정 표현하기 / 오해 지적하기", "관계대명사 what / 관계부사"),
      U("2. Wonderful Nature!", "", G3[1], true),
      U("3. For the Love of Our Country", "알고 있는 내용 진술하기 / 허락 요청하기", "명사절 접속사 if / 과거완료"),
      U("4. Music to My Ears!", "상대방의 의견 묻기 / 앞으로의 계획 묻기", "분사구 (후치수식) / it (가목적어) ~ to부정사"),
      U("5. Critical Minds", "자세한 설명 요청하기 / 의견에 대한 이유 묻기", "분사구문 / so that ~ can"),
      U("6. Words of Wisdom", "상대방을 안심시키기 / 상상한 내용 묻기", "It ~ that 강조구문 / have + 목적어 + 과거분사"),
      U("7. Spend Wisely", "만족이나 불만 묻기 / 후회하는 일 말하기", "접속사 as / 수의 일치"),
      U("8. Wonders of Space Travel", "가능한지 묻기 / 바라는 일 표현하기", "가정법 과거 / with + 명사 + 분사")] },
    "m3-ybm-park": { name: "YBM 시사 (박준언)", grade: 3, units: [
      U("1. All About Me", "궁금증 표현하기 / 가장 좋아하는 것 말하기", "강조의 do / 관계대명사 what"),
      U("2. Experience Different Cultures!", "조언 구하기 / 경고하기", "현재완료진행형 / 명사를 뒤에서 꾸미는 현재분사"),
      U("3. Future Dreams, Future Jobs", "확실성 정도 표현하기 / 의견 표현하기", "It ~ that 강조구문 / have + 목적어 + 과거분사"),
      U("4. Are You a Digital Citizen?", "충고하기 / 불허하기", "to부정사의 의미상 주어 (for + 목적격) / 가정법 과거"),
      U("5. Love for My Country", "알고 있는지 묻기 / 희망·기대 표현하기", "과거완료 / so that + 주어 + 동사"),
      U("6. Meet the World", "주제 소개하기 / 제안·권유하기", "관계대명사의 계속적 용법 / 형용사 + to부정사"),
      U("7. How to Get Along with People", "요청하기 / 감사하기", "관계부사 how / the + 비교급, the + 비교급"),
      U("8. Have Fun with Art!", "관심 표현하기 / 만족이나 불만족 묻기", "분사구문 / be worth -ing"),
      U("9. You Can Do It, Too", "가능성 정도 묻기 / 바람·소원 말하기", "I wish 가정법 과거 / 의문사 없는 간접의문문 (if·whether)")] },
    "m3-ybm-song": { name: "YBM (송미정)", grade: 3, units: [
      U("1. Passion for Life", "정보 묻고 답하기 / 알고 있는지 묻기", "too ~ to부정사 / to부정사의 부정"),
      U("2. Teens' Worries", "동의나 이의 여부 표현하기 / 안심시키기", "분사구문 / 접속사 if"),
      U("3. Healthy Living, a Happy Life", "강조하기 / 안타까움·후회 표현하기", "the + 비교급, the + 비교급 / It ~ that 강조구문"),
      U("4. Safety First", "의무 표현하기 / 가능성 정도 표현하기", "접속사 although / seem to + 동사원형"),
      U("5. Look Inside You", "설명 요청하기 / 대안 묻기", "관계대명사 what / 현재완료진행형"),
      U("6. Buy and Sell Wisely", "허가 여부 묻기 / 제안·권유·요청에 답하기", "as + 원급 + as / 과거완료"),
      U("7. Small Ideas, Big Differences", "궁금증 표현하기 / 생각할 시간 요청하기", "가정법 과거 / so that ~ can"),
      U("8. Healthy Food Around the World", "반복 요청하기 / 추천하기", "not only A but also B / 접속사 while")] },
    "m3-jihak-min": { name: "지학 (민찬규)", grade: 3, units: [
      U("1. We Can Make a Difference", "걱정·염려 묻기 / 기원하기", "관계대명사 what / 지각동사 + 목적어 + 목적격보어"),
      U("2. Chopsticks or a Fork?", "", G3[1], true),
      U("3. Learning from Nature's Genius", "알고 있는지 묻기 / 관심 표현하기", "not only A but also B / 간접의문문"),
      U("4. I Don't See It That Way", "만족이나 불만족 묻기 / 이유 묻기", "과거완료 / 감정의 이유를 나타내는 to부정사"),
      U("5. Which Way to Go?", "가능성 정도 묻기 / 길 묻기", "부정대명사 one / 분사구문"),
      U("6. To Each His Own", "의견 묻기 / 동의하거나 이의 제기하기", "It is ~ that 강조구문 / 접속부사 however"),
      U("7. Homes Everywhere", "바람·소원 표현하기 / 상상하여 말하기", "가정법 과거 / keep·make + 목적어 + 형용사"),
      U("8. Behind the Numbers", "상술하기 / 이해 점검하기", "too ~ to / No one ~")] },
    "m3-chunjae-lee": { name: "천재 (이재영)", grade: 3, units: [
      U("1. What Matters to You?", "감정 표현하기 / 동의·반대하기", "관계대명사 what / 지각동사 + 목적어 + 동사원형"),
      U("2. Animals, Big and Small", "선호 묻고 답하기 / 설명 요청하기", "명사를 뒤에서 꾸미는 분사 / 접속사 since·though"),
      U("3. Be Positive, Be Happy", "주제 소개하기 / 이유 묻고 답하기", "현재완료진행형 / so ~ that"),
      U("4. Opening a Window to the World", "궁금한 점 표현하기 / 도움 제안하기", "관계부사 / 접속사 if·whether"),
      U("5. Are You into Books?", "추천 요청하기 / 기대 표현하기", "과거완료 / It ~ that 강조구문"),
      U("6. Together in Our Community", "충고하기 / 허락 구하기", "It ~ for + 목적격 + to부정사 / 가정법 과거"),
      U("7. Watch Out", "당부하기 / 부탁하기", "분사구문 / 조동사가 있는 수동태"),
      U("8. All Your Dreams Are Worth Chasing", "후회 표현하기 / 수정하기", "조동사 + have p.p. / 관계대명사의 계속적 용법")] },
    "m3-chunjae-jung": { name: "천재 (정사열)", grade: 3, units: [
      U("1. Express Your Feelings", "기쁨이나 슬픔에 대해 묻기 / 기쁨 표현하기", "간접의문문 / 관계대명사의 계속적 용법"),
      U("2. Let's Make Our Town Better", "주제 소개하기 / 감사하기", "과거완료 / 비교급 강조 부사"),
      U("3. Laugh First and Then Think", "기대 표현하기 / 기원하기", "enough + to부정사 / not only A but also B"),
      U("4. Dreaming of My Future", "실망의 원인 묻기 / 충고 구하기", "분사구문 / 관계대명사 what"),
      U("5. Pictures Speak a Thousand Words", "궁금증 표현하기 / 정의하기", "가정법 과거 / 관계대명사 whose"),
      U("6. We Are All Makers", "선호에 대해 묻기 / 싫어하는 것 표현하기", "the + 비교급, the + 비교급 / It ~ that 강조구문"),
      U("7. Fact, Opinion, or Fake", "의견 묻기 / 이의 제기하기", "간접화법 / 접속사 if (~인지)"),
      U("8. Make Peace with Others", "화냄 표현하기 / 화냄에 응대하기", "부정대명사 / 동사 + 목적어 + to부정사")] }
  };
  // 본문 소재 요약 (본문을 옮기지 않고 무엇에 관한 글인지만 우리말로 정리) → 엘리가 비슷한 주제의 새 읽기 글을 써요
  const STORY = {
    "m2-visang-hwang": {
      "1. Inside My World": "학생들이 학교에 늘 들고 다니는 자기만의 소중한 물건을 소개하는 글이에요. 음악을 들려주는 기기, 행운을 가져다준다고 믿는 축구 가방, 꿈을 적어 두는 축구 일기처럼 물건마다 그 학생의 취향과 꿈이 담겨 있어요.",
      "2. All in It Together": "반에서 키우는 이구아나가 사라져 담당 학생이 크게 당황하고, 반 친구들이 저마다 힘을 보태 함께 찾아 나서는 이야기예요. 위기 속에서 서로 돕는 반 친구들의 모습이 중심이에요.",
      "3. That's Creative!": "청소년 발명 대회에서 10대 발명가들이 자기 발명품을 소개해요. 자전거를 굴려 휴대폰을 충전하는 장치, 의자로 바뀌는 가방, 물감 씻은 물을 깨끗하게 거르는 필터처럼 생활 속 불편에서 출발한 아이디어들이에요.",
      "4. Hard Times, Big Wins": "남극 탐험에 나선 탐험대의 배가 얼음에 갇혀 결국 가라앉고, 대장이 끝까지 대원들을 이끌어 모두 살아 돌아오는 과정을 일기 형식으로 따라가는 실화 이야기예요. 절망 속에서도 서로 격려하며 버티는 모습이 핵심이에요.",
      "5. Finding the Best in Life": "작은 완두콩 하나가 아픈 소녀의 창가에 떨어져 싹을 틔우고 자라면서 소녀의 친구가 되어 주는 동화 같은 이야기예요. 작은 존재도 누군가에게 희망이 될 수 있다는 의미를 담고 있어요.",
      "6. How Things Work": "한 소년이 아빠와 캠핑을 가서 해의 움직임, 물수제비, 장작 쌓는 법 같은 자연 속 현상을 과학으로 하나씩 알아 가는 이야기예요. 아빠와 아들의 대화로 과학 원리를 쉽게 풀어 줘요.",
      "7. A Taste of the World": "여러 나라 학생들이 차례로 자기 나라의 '함께 모여 나누는' 음식 전통을 소개하는 글이에요. 한국 학생은 겨울이 오기 전 가족이 모여 김치를 많이 담그는 김장을, 아제르바이잔 학생은 결혼식에서 신부 어깨에 큰 플랫브레드를 올려 행운을 비는 풍습과 온 마을이 함께 빵을 만드는 모습을, 싱가포르 학생은 여러 나라 음식을 한자리에서 먹는 야외 음식 거리(호커 센터)를 소개해요.",
      "8. New Challenges Ahead": "칠레 남부 파타고니아의 거친 자연을 팀으로 함께 통과하는 극한 모험 레이스를 소개하는 글이에요. 레이스의 규칙, 코스, 그리고 자연을 지키기 위해 참가자가 꼭 지켜야 할 약속이 나와요."
    }
  };
  for (const [id, m] of Object.entries(STORY)) { const bk = window.TT_TEXTBOOKS[id]; if (bk) bk.units.forEach(u => { if (m[u.name]) u.story = m[u.name]; }); }
})();
