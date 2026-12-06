#!/usr/bin/env python3
"""Fetch merged pull requests and their reviews from the GitHub REST API.

    python3 fetch_reviews.py --repo studymatch-upt/studymatch --days 30 --out reviews.json

Reads the token from the GITHUB_TOKEN environment variable (never from the command line,
so it doesn't end up in shell history or logs). The owner/repo is passed explicitly:
`gh` and git remotes are not used, because the repo's ssh.github.com:443 remote isn't
recognised by `gh`.

Output: {"repo", "since", "until", "prs": [{number, title, author, created_at, merged_at,
         approvals, approvers, review_comments, comments}]}
"""
import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

API = "https://api.github.com"


def get(path, token):
    request = urllib.request.Request(API + path, headers={
        "Accept": "application/vnd.github+json",
        "User-Agent": "studymatch-quality-report",
        "X-GitHub-Api-Version": "2022-11-28",
        **({"Authorization": f"Bearer {token}"} if token else {}),
    })
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def parse_time(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00")) if value else None


def is_bot(user):
    return not user or user.get("type") == "Bot" or user.get("login", "").endswith("[bot]")


def merged_pulls(repo, token, since):
    page = 1
    while True:
        batch = get(f"/repos/{repo}/pulls?state=closed&sort=updated&direction=desc&per_page=100&page={page}", token)
        if not batch:
            return
        for pr in batch:
            merged = parse_time(pr.get("merged_at"))
            if merged and merged >= since and not is_bot(pr.get("user")):
                yield pr
        if parse_time(batch[-1]["updated_at"]) < since:  # merged_at <= updated_at, nothing older can qualify
            return
        page += 1


def reviews_of(repo, number, token):
    reviews, page = [], 1
    while True:
        batch = get(f"/repos/{repo}/pulls/{number}/reviews?per_page=100&page={page}", token)
        reviews.extend(batch)
        if len(batch) < 100:
            return reviews
        page += 1


def collect(repo, token, days, now=None):
    until = now or datetime.now(timezone.utc)
    since = until - timedelta(days=days)
    prs = []
    for pr in merged_pulls(repo, token, since):
        author = pr["user"]["login"]
        merged_at = parse_time(pr["merged_at"])
        approvers = sorted({
            r["user"]["login"] for r in reviews_of(repo, pr["number"], token)
            if r.get("state") == "APPROVED" and not is_bot(r.get("user"))
            and r["user"]["login"] != author
            and (parse_time(r.get("submitted_at")) or merged_at) <= merged_at
        })
        detail = get(f"/repos/{repo}/pulls/{pr['number']}", token)
        prs.append({
            "number": pr["number"],
            "title": pr["title"],
            "author": author,
            "created_at": pr["created_at"],
            "merged_at": pr["merged_at"],
            "approvals": len(approvers),
            "approvers": approvers,
            "review_comments": detail.get("review_comments", 0),
            "comments": detail.get("comments", 0),
        })
    prs.sort(key=lambda p: p["number"])
    return {"repo": repo, "since": since.isoformat(timespec="seconds"),
            "until": until.isoformat(timespec="seconds"), "prs": prs}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--repo", required=True, help="owner/name")
    parser.add_argument("--days", type=int, default=30)
    parser.add_argument("--out", required=True)
    args = parser.parse_args(argv)
    try:
        data = collect(args.repo, os.environ.get("GITHUB_TOKEN", ""), args.days)
    except urllib.error.HTTPError as error:
        sys.exit(f"GitHub API error {error.code} for {error.url}: {error.reason}")
    except urllib.error.URLError as error:
        sys.exit(f"cannot reach the GitHub API: {error.reason}")
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=2, ensure_ascii=False)
    print(f"{len(data['prs'])} merged PRs written to {args.out}")


if __name__ == "__main__":
    main()
