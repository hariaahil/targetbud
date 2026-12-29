import React, { useEffect } from "react";
import { AdFrame, useMediaMatches } from "./AdFrame.jsx";
import "./targetbud-blog.css";

function BlogAd({placement,width,height,adKey}) {
 return <AdFrame placement={placement} width={width} height={height} adKey={adKey} className="tb-ad-slot tb-blog-ad-slot" labelClassName="tb-ad-label" />;
}
function BlogAdHeader({prefix}) {
 const isMobile = useMediaMatches("(max-width: 760px)");
 return <div className="tb-blog-ad-header" aria-label="Advertisement">{isMobile ? <BlogAd placement={prefix+'-mobile-banner'} width={320} height={50} adKey="6654b798bd3f492d6eb36790e0bed79a"/> : <BlogAd placement={prefix+'-leaderboard'} width={728} height={90} adKey="45e8d70ff721166ab007a0579d5ffe70"/>}</div>;
}
function BlogAdRails({prefix}) {
 const isWide = useMediaMatches("(min-width: 1800px)");
 if (!isWide) return null;
 return <><aside className="tb-blog-ad-rail tb-blog-ad-rail-left" aria-label="Advertisement"><BlogAd placement={prefix+'-left-skyscraper'} width={160} height={600} adKey="394f1079540496856af96ae41087924d"/></aside><aside className="tb-blog-ad-rail tb-blog-ad-rail-right" aria-label="Advertisement"><BlogAd placement={prefix+'-right-skyscraper'} width={160} height={600} adKey="394f1079540496856af96ae41087924d"/></aside></>;
}
const articles = [
{
 slug:"seo-audit-checklist-for-small-business-websites",
 category:"SEO fundamentals",
 date:"2026-12-22",
 title:"SEO Audit Checklist for Small Business Websites: 15 Checks That Matter",
 seoTitle:"Small Business Website SEO Audit Checklist | TargetBud",
 description:"A practical website SEO audit checklist covering indexing, titles, headings, links, sitemaps, mobile usability and content quality—with clear fixes.",
 intro:"A useful SEO audit does not start by chasing a score. It starts by checking whether search engines can access your important pages, understand what each page is about and find a good experience for visitors. Use this 15-point checklist to review the foundations of a small business website.",
 sections:[
 ["1. Confirm that important pages can be crawled","Open your key pages in a private browser window and confirm they load without login, access restrictions or server errors. Search engines need to fetch the page before they can evaluate it. Check the HTTP response too: important pages should normally return 200, while permanently moved pages should use a relevant 301 redirect. Avoid redirect chains and redirecting unrelated deleted pages to the homepage."],
 ["2. Check robots.txt without blocking useful content","Visit /robots.txt and review every Disallow rule. The file controls crawler access; it is not a reliable way to remove a URL from search results. Do not block CSS or JavaScript resources that Google needs to render a page. If a page must stay out of search, use an appropriate noindex directive and make sure crawlers can access that directive."],
 ["3. Submit a clean XML sitemap","Include canonical, indexable URLs that return successful responses. Exclude redirects, error pages, duplicate URL variants and noindex pages. Keep the sitemap current when pages are added or removed, declare its location in robots.txt and submit it in Google Search Console. A sitemap helps discovery; it does not guarantee crawling or indexing."],
 ["4. Give every important page a unique title","Write a concise title that accurately describes the page and naturally includes its primary topic. Make titles distinct across pages. Avoid repeating the same keyword, stuffing locations into every title or using vague labels such as Home Page. Put the most useful wording first and append your brand consistently where it reads naturally."],
 ["5. Write helpful meta descriptions","A meta description should summarise the page and help a searcher decide whether to visit. Make it specific, readable and unique. There is no fixed character limit that guarantees a full snippet; Google may show a different passage from the page. Do not treat the description as a direct ranking switch."],
 ["6. Use one clear main heading","Give each page a descriptive H1 that tells visitors what the page is about. Use H2s for major sections and H3s for subsections where useful. Headings are for structure and comprehension, not a place to repeat keywords mechanically. A page can technically contain multiple headings, but a clear primary heading makes the purpose easier to understand."],
 ["7. Match the page to a real search need","Before writing, identify the question the visitor is trying to answer. A service page should explain the service, who it helps, what is included, the process and the next step. An educational article should answer its topic thoroughly and link to useful next resources. Do not create near-identical pages just to target tiny keyword variations."],
 ["8. Improve thin or unhelpful content","There is no universal word count that makes a page rank. A page should be as complete as the task requires, with original information, examples and practical steps. Remove filler, repeated introductions and generic paragraphs that do not help the reader. Add detail where a reader would otherwise need to search again to finish the task."],
 ["9. Add descriptive internal links","Link related pages using anchor text that explains the destination. Important pages should be reachable through ordinary HTML links, not only through forms or scripts. Create a sensible hierarchy: homepage to key categories or services, then to detailed pages. Fix broken internal links and avoid orphan pages."],
 ["10. Make images understandable and efficient","Use descriptive file names where practical, provide useful alt text for meaningful images and empty alt text for purely decorative images. Compress images and choose dimensions appropriate to their display size. Avoid stuffing keywords into alt text; describe the image in context."],
 ["11. Choose one canonical URL per page","Use a self-referencing canonical on the preferred version of a page. Keep internal links, sitemap entries and redirects consistent with that choice. Canonical tags are hints, not commands, so conflicting signals can make the preferred URL less clear. Check HTTP/HTTPS, www/non-www, trailing slash and parameter variants."],
 ["12. Check mobile usability and page experience","Test the actual page on a phone. Text should be readable without zooming, navigation should be usable, buttons should have enough space and content should not overflow horizontally. Review Core Web Vitals using field data when available; do not assume a single lab score describes every visitor's experience."],
 ["13. Add structured data only when it fits","Use valid structured data that accurately represents visible page content and follows the relevant search feature guidelines. Choose the correct type, keep required properties accurate and test the markup. Structured data can make a page eligible for enhanced presentation; it does not guarantee a rich result or a higher ranking."],
 ["14. Build trust and demonstrate first-hand knowledge","Identify who publishes the content and make contact information easy to find. Explain methods, limitations and sources when they matter. For business pages, provide genuine service details and accurate business information. Avoid fabricated reviews, fake author credentials and unsupported claims."],
 ["15. Measure outcomes and revisit issues","Connect Google Search Console to monitor indexing, queries, impressions, clicks and page performance. Compare changes over time rather than expecting instant results. Prioritise errors that block important pages, then improve content and internal linking. Re-run a crawl after major changes to confirm that fixes worked."]
 ],
 conclusion:"Start with access, indexability and broken URLs, then improve page relevance, content usefulness and internal navigation. You can use the TargetBud free website SEO audit to review titles, descriptions, headings, canonicals, redirects, sitemap signals and internal links. Treat its findings as a diagnostic starting point, not a promise of rankings."
},
{
 slug:"how-to-write-seo-friendly-blog-posts",
 category:"Content strategy",
 date:"2026-12-22",
 title:"How to Write SEO-Friendly Blog Posts: A Practical Step-by-Step Guide",
 seoTitle:"How to Write SEO-Friendly Blog Posts | TargetBud",
 description:"Learn how to plan, structure and publish useful SEO blog posts with search intent, titles, headings, internal links, original examples and on-page checks.",
 intro:"An SEO-friendly blog post is not a page padded to reach a word target. It is a useful answer to a real question, organised so readers can understand it and search engines can interpret it. This guide walks through the process from topic selection to publishing and updating.",
 sections:[
 ["Start with the reader's question","Write down the problem the reader wants to solve. Search the topic and review the kinds of pages that appear: tutorials, comparisons, definitions, checklists or product pages. This helps identify intent. Do not copy competitors; look for unanswered questions, confusing explanations and opportunities to add first-hand examples."],
 ["Choose one primary topic and a natural vocabulary","Pick a focused topic for the article and use the main phrase naturally in the title, H1, introduction and relevant subheadings. Include related terms only where they help explain the subject. Avoid repeating the exact phrase in every paragraph. Search engines understand language in context, while readers quickly notice awkward repetition."],
 ["Create a title that makes a clear promise","A strong title describes the page accurately and gives readers a reason to choose it. Put the core subject near the beginning when it reads naturally. Avoid exaggerated claims, misleading numbers and titles that promise results the article cannot deliver. Make the title unique across your website."],
 ["Write a concise, specific meta description","Summarise the article's actual benefit in plain language. Include the main subject naturally and distinguish the page from other articles. Google may use the description or choose text from the page, so make the on-page introduction useful too. Do not repeat a generic site-wide description on every post."],
 ["Use a readable heading hierarchy","Use one clear H1 for the article title. Break the body into meaningful H2 sections and use H3s for subsections. Headings should describe the section that follows. Avoid using heading tags only to make text larger; use CSS for visual styling. A contents list can help readers navigate longer guides."],
 ["Decide the right content length from the task","There is no official ideal word count. A focused answer may be short; a complete tutorial or reference guide may need substantially more detail. As an editorial planning range, many substantial beginner guides land around 1,200–2,000 words, but this is a workflow suggestion, not a Google ranking requirement. Add examples, caveats and steps only when they improve the answer."],
 ["Make the content genuinely original and useful","Explain the reasoning behind recommendations. Include screenshots, tested examples, calculations, checklists or lessons from real work when you have them. Cite reliable sources for claims that need evidence. Do not invent experiments, quotes, statistics, testimonials or author experience. If information is uncertain or changes often, say so and date the update."],
 ["Write an introduction that gets to the point","In the opening, confirm the reader is in the right place and explain what the guide will help them do. Avoid long generic statements about how important the topic is. Give the answer or a useful summary early, then expand with detail in the sections that follow."],
 ["Add internal links with descriptive anchors","Link to relevant guides, service pages and tools where they genuinely help. Use anchor text that describes the destination, such as 'run a website SEO audit' rather than 'click here'. Link to the most useful next step without forcing a sales pitch into every section. Check that the destination works and is indexable."],
 ["Use external references responsibly","When a claim depends on a search engine policy, technical standard or research finding, link to the original authoritative source where possible. Keep citations close to the claim they support. Avoid linking to low-quality sources just to increase the number of outbound links."],
 ["Format for scanning and accessibility","Use short paragraphs, descriptive lists, tables when comparison is clearer, and meaningful image alternatives. Keep contrast readable and ensure links are distinguishable. A table should clarify information rather than repeat the same text in a different layout. On mobile, check that tables and code examples remain usable."],
 ["Add a clear author and update process","Show an accurate author or publisher identity and provide a way to contact the site. Review posts when facts, interfaces or recommendations change. Update the visible date only when a meaningful revision has occurred; do not change dates simply to appear fresh. Remove or consolidate outdated pages when they no longer serve a purpose."],
 ["Review technical SEO before publishing","Confirm the page returns HTTP 200, has a unique title and description, a self-canonical URL, an indexable robots directive and a working mobile layout. Add it to relevant internal links and the XML sitemap. Check images, structured data if applicable, and ensure there are no accidental noindex tags or blocked resources."],
 ["Measure and improve after publication","Use Search Console to see whether the URL is indexed and which queries generate impressions. Look at clicks and engagement alongside the query intent. If impressions are present but clicks are weak, reassess the title and snippet. If visitors do not find the answer, improve the content itself. Avoid changing many elements at once if you want to understand what helped."]
 ],
 conclusion:"Plan around intent, write the complete answer, make it easy to navigate and check the technical basics before publishing. Use the TargetBud audit tool to review on-page elements after the post is live, then monitor real search performance in Search Console."
},
{
 slug:"title-tags-meta-descriptions-headings-guide",
 category:"On-page SEO",
 date:"2026-12-22",
 title:"Title Tags, Meta Descriptions and Headings: How to Optimise Them Correctly",
 seoTitle:"Title Tags, Meta Descriptions and Headings | TargetBud",
 description:"A clear guide to SEO title tags, meta descriptions and H1–H3 headings: practical examples, common mistakes and a simple quality-control checklist.",
 intro:"Title tags, meta descriptions and headings help communicate what a page is about. They serve different purposes, so they should not be written as three copies of the same keyword phrase. This guide explains how to make each element clear, distinct and useful.",
 sections:[
 ["Title tags: describe the page in search results","The HTML title element is commonly used as the clickable title in search results, although Google may generate a different title link. Write a unique, accurate title for each important URL. Lead with the page's subject where natural, include a meaningful qualifier if it helps and use the brand name consistently without making every title excessively long."],
 ["A title formula that stays natural","A useful pattern is 'Primary topic – specific benefit | Brand'. For example, 'Website SEO Audit Checklist – 15 Practical Checks | TargetBud'. Treat this as a writing pattern, not a rigid formula. If the title sounds repetitive or over-optimised when read aloud, simplify it."],
 ["Avoid common title tag mistakes","Do not use the same title on every page, stuff multiple keyword variations, repeat the brand several times or promise something the page does not deliver. Avoid vague titles such as 'Services' when the page can be more descriptive. Do not create a different URL for every tiny wording variation."],
 ["Meta descriptions: help the right visitor choose","Meta descriptions are short summaries that may be used as search snippets. Write one that explains the page's purpose and what a visitor will learn or do. Include a natural call to action only if it fits. Google may generate snippets from page content, so the first paragraphs should also accurately explain the page."],
 ["Do meta descriptions directly improve rankings?","A meta description is not a direct ranking factor in the usual sense. Its value is helping searchers understand the result and potentially improving qualified clicks. A compelling description cannot compensate for irrelevant or unhelpful page content. Do not promise that a specific character count will always display in full."],
 ["H1 headings: state the page's main subject","The H1 should make the page's primary topic obvious to a visitor. It can be similar to the title tag but does not need to be identical. A title can be written for a search result while the H1 can be a slightly more conversational on-page heading. Both should accurately describe the same page."],
 ["H2 and H3 headings: organise the explanation","Use H2 headings to divide the main ideas and H3 headings for relevant subsections. A logical hierarchy helps readers scan and understand the content. Do not skip heading levels just for visual styling, and do not force keywords into every heading. If a heading does not help a reader predict what follows, rewrite it."],
 ["Examples of weak and stronger metadata","Weak title: 'SEO | SEO Services | Best SEO'. Stronger title: 'Technical SEO Services for Growing Websites | TargetBud'. Weak description: 'We offer the best services. Contact us today.' Stronger description: 'Find crawl, indexing and on-page SEO issues with a practical audit that explains what to review next.' Weak H1: 'Welcome'. Stronger H1: 'Find and Fix Common Website SEO Issues'."],
 ["Keep each page focused on one purpose","A homepage, service page, contact page and educational article should not all target the same title and heading. Give each URL a distinct role. If two pages answer the same intent with near-identical content, consider whether one stronger page would serve visitors better and whether a redirect or canonical is appropriate."],
 ["Check the rendered page, not only the editor","Inspect the final HTML and confirm the title element, meta description, canonical and headings are present in the rendered document. Check that client-side scripts do not replace them with generic values. Confirm that the page is not accidentally blocked by robots.txt or marked noindex."],
 ["Use a simple quality-control checklist","Before publishing, confirm: the title is unique and accurate; the description is specific; the H1 clearly names the topic; H2/H3 headings form a useful outline; the first paragraph answers the page's purpose; internal links work; the canonical points to the preferred URL; and the page is indexable. Recheck important pages after template changes."],
 ["Remember that metadata is only one part of SEO","Search visibility also depends on helpful content, technical accessibility, site structure, relevance, competition and many other signals. Do not spend hours adjusting a title while the page is slow, broken, thin or disconnected from the rest of the site. Fix the issues that most affect users and search engine access first."]
 ],
 conclusion:"Write metadata for clarity and headings for structure. Keep every page distinct, avoid mechanical keyword repetition and validate the final HTML. Run a TargetBud free SEO audit to identify missing titles, descriptions, heading issues and other on-page checks."
}
];

function setPageMeta(title, description, path, schema) {
 document.title = title;
 const desc = document.querySelector('meta[name="description"]');
 if (desc) desc.setAttribute("content", description);
 let canonical = document.querySelector('link[rel="canonical"]');
 if (!canonical) { canonical=document.createElement("link"); canonical.rel="canonical"; document.head.appendChild(canonical); }
 canonical.href = "https://targetbud.com" + path;
 let ld = document.getElementById("tb-blog-jsonld");
 if (!ld) { ld=document.createElement("script"); ld.id="tb-blog-jsonld"; ld.type="application/ld+json"; document.head.appendChild(ld); }
 ld.textContent = JSON.stringify(schema);
}

export function getBlogArticle(path) {
 const slug = path.replace(/^\/blog\/?/, "").replace(/\/$/, "");
 return articles.find(article => article.slug === slug) || null;
}

export function BlogHome() {
 useEffect(() => {
  setPageMeta("SEO Blog: Practical SEO Guides and Tutorials | TargetBud","Learn practical SEO with TargetBud guides on website audits, technical SEO, content writing, titles, meta descriptions and headings.","/blog",{"@context":"https://schema.org","@type":"CollectionPage","name":"TargetBud SEO Blog","url":"https://targetbud.com/blog","description":"Practical SEO guides and tutorials from TargetBud."});
 },[]);
 return <main className="tb-blog-page"><header className="tb-blog-hero"><span className="section-kicker">TARGETBUD LEARNING CENTRE</span><h1>Practical SEO guides to help your website grow.</h1><p>Understand technical SEO, create useful content and improve the foundations that help search engines discover and understand your pages.</p><a className="button button-primary" href="/#analyze">Run a free website SEO audit ↗</a></header><BlogAdHeader prefix="blog-index"/><BlogAdRails prefix="blog-index"/><section className="tb-blog-list" aria-label="SEO articles">{articles.map((article,index)=><React.Fragment key={article.slug}><article className="tb-blog-card" key={article.slug}><div className="tb-blog-card-meta"><span>{article.category}</span><time dateTime={article.date}>{new Date(article.date+"T00:00:00Z").toLocaleDateString("en-US",{year:"numeric",month:"long",day:"numeric",timeZone:"UTC"})}</time></div><h2><a href={"/blog/"+article.slug}>{article.title}</a></h2><p>{article.description}</p><a className="tb-blog-read" href={"/blog/"+article.slug}>Read the guide <span aria-hidden="true">↗</span></a></article>{index===1&&<BlogAd placement="blog-index-inline-rectangle" width={300} height={250} adKey="7436fc51ca0c19f58b0046ad8c45a2be"/>}</React.Fragment>)}</section><aside className="tb-blog-note"><h2>Turn SEO checks into practical next steps</h2><p>Use the free TargetBud website audit to review page titles, meta descriptions, headings, canonical URLs, redirects and internal links.</p><a href="/#analyze">Check your website ↗</a></aside></main>;
}

export function BlogArticle({article}) {
 const url="https://targetbud.com/blog/"+article.slug;
 useEffect(() => {
  setPageMeta(article.seoTitle||article.title+" | TargetBud",article.description,"/blog/"+article.slug,{"@context":"https://schema.org","@type":"BlogPosting","mainEntityOfPage":{"@type":"WebPage","@id":url},"headline":article.title,"description":article.description,"datePublished":article.date,"dateModified":article.date,"author":{"@type":"Organization","name":"TargetBud","url":"https://targetbud.com/about"},"publisher":{"@type":"Organization","name":"TargetBud","url":"https://targetbud.com/","logo":{"@type":"ImageObject","url":"https://targetbud.com/favicon.svg"}}});
 },[article,url]);
 return <main className="tb-blog-article"><nav className="tb-blog-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span><a href="/blog">Blogs</a><span>/</span><span aria-current="page">{article.category}</span></nav><BlogAdHeader prefix="blog-article"/><BlogAdRails prefix="blog-article"/><article><header className="tb-blog-article-head"><span className="section-kicker">{article.category}</span><h1>{article.title}</h1><p className="tb-blog-article-intro">{article.intro}</p><div className="tb-blog-byline"><span>By TargetBud Editorial Team</span><time dateTime={article.date}>{new Date(article.date+"T00:00:00Z").toLocaleDateString("en-US",{year:"numeric",month:"long",day:"numeric",timeZone:"UTC"})}</time></div></header><div className="tb-blog-article-body">{article.sections.map(([heading,body],i)=><section key={heading}><h2>{heading}</h2><p>{body}</p>{i===2&&<BlogAd placement="blog-article-inline-rectangle" width={300} height={250} adKey="7436fc51ca0c19f58b0046ad8c45a2be"/>}{i===3&&<aside className="tb-blog-inline-tip"><strong>Quick reminder</strong><p>Make the page clearer for a person first. Search optimisation should support the reader's task, not get in its way.</p></aside>}</section>)}<section className="tb-blog-conclusion"><h2>Final thoughts</h2><p>{article.conclusion}</p><a className="button button-primary" href="/#analyze">Run a free SEO audit ↗</a></section></div></article><aside className="tb-blog-related"><h2>Continue learning</h2><a href="/blog">Explore all SEO guides ↗</a><span>Have a question? <a href="/contact">Contact TargetBud</a>.</span></aside></main>;
}
