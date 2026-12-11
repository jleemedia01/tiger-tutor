// 타이거튜터 교과서별 단원 목록 (2022 개정 중학교 영어 1·2, 2026년 사용 교과서)
// 단원명·의사소통 기능·언어 형식 '이름'만 공개 목차/학습자료에서 정리했고, 교과서 본문·대화문은 옮기지 않았다.
// est:true = 그 단원의 문법(또는 기능)을 공개자료로 확인하지 못해 학년 일반 진도로 채운 것 → 선생님 페이지에서 고칠 수 있다.
// 중3은 2022 개정 교과서가 2027년부터 쓰이므로 아직 없다 (기본 교육과정 사용).
(function () {
  const U = (name, func, grammar, est) => ({ name, func, grammar, est: !!est });
  // 학년 일반 진도 (확인 못 한 단원에 씀)
  const G1 = ["be동사 / 일반동사 현재", "현재진행형 / 조동사 can·will", "과거시제 / 명령문", "to부정사 (명사적 용법) / 접속사 when",
    "동명사 / 감각동사 + 형용사", "비교급 / 최상급", "접속사 that / 감탄문", "수여동사 / to부정사 (부사적 용법)"];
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
      U("8. Explore the Night Sky", "알고 있는지 묻기 / 기대 표현하기", "접속사 if / 가주어 it")] }
  };
})();
