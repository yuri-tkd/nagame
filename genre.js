// GENRE - guesses what a video is about. No AI and no cost: it looks for
// words in the title, the creator's tags and the start of the description.
// If no words match, it uses the category the creator picked on YouTube.
//
// To improve it, just add words to these lists (small letters only).
const GENRE_WORDS = {
  "Gaming": ["gaming", "funnygaming", "gameplay", "walkthrough", "playthrough", "let's play", "gta", "gta 5", "gta v", "grand theft auto", "minecraft", "fortnite", "roblox", "elden ring", "valorant", "league of legends", "pokemon", "zelda", "mario", "call of duty", "fifa", "ps5", "nintendo", "xbox", "boss fight", "speedrun", "video game", "gamer", "esports", "genshin", "honkai", "ゲーム", "ゲーム実況", "原神", "スプラトゥーン", "マイクラ"],
  "Music": ["official mv", "mv", "m/v", "music video", "official video", "official audio", "lyrics", "lyric video", "cover song", "duet", "karaoke", "concert", "live performance", "song", "songs", "album", "remix", "jpop", "kpop", "vocaloid", "hatsune miku", "miku", "guitar", "piano", "歌ってみた", "音楽", "ライブ映像", "主題歌"],
  "Movies & TV": ["tvshow", "movie", "movies", "film", "netflix", "trailer", "cinema", "marvel", "avengers", "mcu", "disney", "pixar", "hbo", "movie review", "movie scene", "spoiler", "film review", "director", "tv show", "映画", "ドラマ", "予告"],
  "Anime & VTubers": ["chainsawman", "anime", "manga", "one piece", "jujutsu kaisen", "chainsaw man", "naruto", "demon slayer", "attack on titan", "frieren", "hololive", "nijisanji", "vtuber", "vtubers", "アニメ", "ホロライブ", "にじさんじ", "漫画", "呪術廻戦", "メダリスト"],
  "Sports": ["highlights", "premier league", "nba", "nfl", "mlb", "ufc", "football", "soccer", "basketball", "baseball", "tennis", "boxing", "olympics", "champions league", "world cup", "figure skating", "figureskating", "iceskating", "skating", "野球", "サッカー", "大谷", "フィギュアスケート"],
  "Fitness & Health": ["workout", "gym", "fitness", "bodybuilding", "exercise", "exercises", "dumbbell", "weight loss", "muscle", "stretching", "yoga", "筋トレ", "ダイエット"],
  "News & Politics": ["breaking news", "election", "president", "government", "politics", "congress", "ニュース", "政治", "選挙", "政府", "速報"],
  "Learning": ["tutorial", "lecture", "course", "lesson", "explained", "how it works", "calculus", "math", "mathematics", "statistics", "physics", "chemistry", "biology", "history", "science", "sql", "python", "programming", "excel", "crash course", "exam", "world war", "ww2", "解説", "講座", "勉強", "歴史", "数学"],
  "Nature & Animals": ["wildlife", "nature", "animal", "animals", "bbc earth", "ocean life", "national geographic", "cat", "cats", "dog", "dogs", "puppy", "kitten", "aquarium", "動物", "猫", "犬", "自然"],
  "Tech": ["iphone", "android", "macbook", "laptop", "smartphone", "gadget", "gadgets", "unboxing", "ipad", "gpu", "pc build", "chatgpt", "ガジェット"],
  "Cars": ["bmw", "e92", "m3", "porsche", "toyota", "honda", "mercedes", "ferrari", "supercar", "car review", "drift", "horsepower", "test drive", "車"],
  "Food": ["food", "street food", "recipe", "cooking", "restaurant", "mukbang", "ramen", "sushi", "chef", "eating", "kfc", "mcdonald's", "baking", "料理", "ラーメン", "グルメ", "レシピ"],
  "Travel & Vlogs": ["vlog", "travel", "travel guide", "walking tour", "trip", "itinerary", "day in my life", "day in the life", "hotel", "first time in", "旅行", "日常"],
  "Comedy": ["comedy", "stand up", "standup", "stand up comedy", "comedian", "skit", "parody", "sketch comedy", "funny", "funniest", "laughing", "hilarious", "funnymoments", "月曜から夜ふかし", "ガキの使い", "芸人", "面白", "おもしろ", "お笑い", "コント"],
  "Entertainment": ["ishowspeed", "kai cenat", "mrbeast", "irl stream", "irl", "just chatting", "twitch clips", "prank", "challenge", "celebrity", "talk show", "reality show", "podcast", "joe rogan", "interview"],
  "Self-improvement": ["productivity", "doomscrolling", "dopamine", "attention span", "how to focus", "short form", "discipline", "habits", "motivation", "self improvement", "study tips", "screen time"]
};

// YouTube's own categories, renamed to match the list above
const YOUTUBE_CATEGORIES = {
  "Film & Animation": "Movies & TV",
  "Autos & Vehicles": "Cars",
  "Pets & Animals": "Nature & Animals",
  "Travel & Events": "Travel & Vlogs",
  "Education": "Learning",
  "Science & Technology": "Tech",
  "People & Blogs": "Other"
};

// Is this word in the text? ("cat" must not match "education")
function hasWord(text, word) {
  if (!/^[\x00-\x7F]+$/.test(word)) return text.includes(word); // Japanese has no spaces
  const safe = word.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&");
  return new RegExp("(^|[^a-z0-9])" + safe + "($|[^a-z0-9])").test(text);
}

function countWords(text, words) {
  return words.filter(word => hasWord(text, word)).length;
}

// video = { title, tags: [...], description, category }
function guessGenre(video) {
  const title = (video.title || "").toLowerCase();
  const tags = (video.tags || []).join(" | ").toLowerCase();
  const description = (video.description || "").slice(0, 300).toLowerCase();
  const fallback = YOUTUBE_CATEGORIES[video.category] || video.category || "Other";

  let best = fallback;
  let bestScore = 1; // a genre needs at least 2 points to replace YouTube's category
  for (const genre in GENRE_WORDS) {
    const words = GENRE_WORDS[genre];
    // The title says the most, then tags, then the description.
    // The limits stop one long list of tags from deciding everything.
    let score = Math.min(countWords(title, words), 2) * 3 +
                Math.min(countWords(tags, words), 2) * 2 +
                Math.min(countWords(description, words), 2);
    if (genre === fallback && score > 0) score = score + 1; // YouTube agrees
    if (score > bestScore) {
      best = genre;
      bestScore = score;
    }
  }
  return best;
}
