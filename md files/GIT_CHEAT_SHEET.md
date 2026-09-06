# 🐙 Git Cheat Sheet & Beginner Guide

A quick reference guide for working with Git in this repository and beyond.

---

## 🧠 The Core Mental Model

```
[ Working Directory ]  --( git add )-->  [ Staging Area ]  --( git commit )-->  [ Local Repo ]  --( git push )-->  [ Remote / GitHub ]
  (files you edit)                         (the shopping cart)                     (the photo album)                   (cloud backup)
```

---

## ⚙️ 1. Setup & Configuration (Run Once)

| Command | What it does |
| :--- | :--- |
| `git config --global user.name "Your Name"` | Sets your commit author name. |
| `git config --global user.email "email@example.com"` | Sets your commit email. |
| `git init` | Turns the current folder into a new Git repository (`.git` folder). |
| `git clone <url>` | Downloads a full repository from GitHub onto your computer. |

---

## 🔁 2. Daily Workflow (The 95% You Use Every Day)

| Command | What it does | Example / Note |
| :--- | :--- | :--- |
| **`git status`** | Shows what files have been changed, staged, or untracked. | *Run this constantly to check where you are.* |
| **`git add <file>`** | Moves a specific file to the **Staging Area**. | `git add src/main.js` |
| **`git add .`** | Stages **all** modified and new files at once. | Prepares everything for commit. |
| **`git commit -m "message"`** | Permanently saves a snapshot of the staged files with a description. | `git commit -m "feat: add weather fetch"` |
| **`git log`** | Shows a history of all past commits. | Press `q` to exit. |
| **`git log --oneline`** | Shows commit history in a compact one-line format. | Great for a quick overview. |

---

## 🔍 3. Inspecting & Comparing

| Command | What it does |
| :--- | :--- |
| `git diff` | Shows exact line-by-line changes in files that haven't been staged yet. |
| `git diff --staged` | Shows line-by-line changes for files that *are* staged with `git add`. |
| `git show <commit_id>` | Shows what changed inside a specific commit snapshot. |

---

## 🌿 4. Branching (Working on Features Safely)

| Command | What it does |
| :--- | :--- |
| `git branch` | Lists all your local branches (with `*` showing the current one). |
| `git branch <branch-name>` | Creates a new branch. |
| `git switch <branch-name>` *(or `git checkout`)* | Switches to that branch. |
| `git switch -c <branch-name>` | **Creates AND switches** to a new branch in one command. |
| `git merge <feature-branch>` | Merges changes from `<feature-branch>` into your current branch. |
| `git branch -d <branch-name>` | Deletes a branch once it's merged. |

---

## ⏪ 5. Undoing & Fixing Mistakes ("Oops" Commands)

| Command | What it does |
| :--- | :--- |
| `git restore <file>` | Discards uncommitted changes in a file (reverts to last commit). |
| `git restore --staged <file>` | Un-stages a file from `git add` without deleting your edits. |
| `git commit --amend -m "new msg"` | Fixes the typo or message of your *very last commit*. |
| `git revert <commit_id>` | Safely undos an old commit by creating a new commit that reverses it. |
| `git reset --soft HEAD~1` | Undos the last commit, but keeps all your written code in staging. |
| `git reset --hard HEAD~1` | ⚠️ **Danger**: Completely wipes out the last commit and all its code changes. |

---

## 📦 6. Stashing (Temporary Pause)

| Command | What it does |
| :--- | :--- |
| `git stash` | Temporarily shelves/hides all your uncommitted changes. |
| `git stash pop` | Restores your shelved changes back onto your working files. |

---

## ☁️ 7. Remote & GitHub (Sharing & Backups)

| Command | What it does |
| :--- | :--- |
| `git remote add origin <url>` | Links your local repo to a remote repository on GitHub. |
| `git push -u origin master` *(or `main`)* | Uploads your local commits to GitHub. |
| `git pull` | Downloads and merges the latest changes from GitHub to your PC. |
| `git fetch` | Checks GitHub for updates without modifying your local code. |

---

## 🚀 Standard Daily Routine

```powershell
# 1. Check what changed
git status

# 2. Stage changes
git add .

# 3. Commit checkpoint
git commit -m "feat: description of what you did"
```
