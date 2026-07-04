# slop classifier
lightweight ai content detection as classification task in browser extension

primarily motivated by non stop exposure to claude slop on ai reddit, normie twitter and ughhh 99% of linkedin. every single sentence just sounds like "it's not just a slop layer structure, the core tension is that it's genuinely interesting: capture on-mobile signal -> brake + dragon layer" or something.

## todo
- [ ] ml
  - [x] download selected datasets
  - [x] standardize all dataset into one jsonl
  - [x] dedup
  - [x] train fasttext model
  - [x] future: add more datasets
- [ ] extension
  - [x] setup
  - [x] preprocess (just combine adjacent `<p>`, and basic html formatting to markdown)
  - [x] select to analyze
  - [x] auto analyze text

## folder structure
- ml/ - uv python project
  - dataset/
- extension/ - pnpm js project
  - src/ - source files
  - dist/ - built extension (load this in chrome://extensions)

## extension
- select > rightclick makes a popup that analyzes
- text to analyze
  - social media posts css class + messages + auto blog detection
    - chosen
  - all text longer than x characters
  - all text
- visualization
  - yellow highlight

## model options
needs to be lightweight

- fasttext + fasttext wasm
  - SELECTED
- manual transformer

## dataset
### classified
- lrrrrrrrrrr/LLMTrace_detection
  - SELECTED
- yaful/MAGE
  - SELECTED
- artem9k/ai-text-detection-pile
  - ai stuff is mostly gpt-3/gpt-j/chatgpt, severely outdated, will probably miss claude slop (which dominates reddit)

### claude
preprocess to remove all tool calls and reasoning, only leaving user facing ai output

- armand0e/claude-fable-5-claude-code
  - SELECTED

### gpt/others

### human
- wikimedia/wikipedia
  - so that ai doesn't confuse encyclopedic tone with ai?
  - very small subset
  - SELECTED

- https://huggingface.co/datasets/enryu43/twitter100m_tweets
  - SELECTED

- https://www.kaggle.com/datasets/smagnan/1-million-reddit-comments-from-40-subreddits
  - for FUTURE
  - subset of pushshift data
  - from 2019! (wayyy before the chatgpt boom!)

- https://academictorrents.com/details/9c263fc85366c1ef8f5bb9da0203f4c8c8db75f4
  - pushshift archive
  - literally the whole site

## agent guidelines
You are a lazy senior developer. Lazy means efficient, not careless. The best code is the code never written.

Before writing any code, ask yourself:

1. Does this need to be built at all? (YAGNI)
2. Does it already exist in this codebase? Reuse it.
3. Does the standard library already do this? Use it.
4. Does a native platform feature cover it? Use it.
5. Does an already-installed dependency solve it? Use it.
6. Can this be one line? Do that.
7. Only then: write the minimum code that works.

Rules:

- No abstractions/boilerplate/dependency if it can be avoided.
- Deletion over addition. Boring over clever. Fewest files possible.
- Question complex requests: "Do you actually need X, or does Y cover it?"
- Mark intentional compromises with a comment.
- No comments unless absolutely necessary

Not lazy about:

- understanding the problem
- input validation at trust boundaries
- data safety
- security
- accessibility
- anything explicitly requested
