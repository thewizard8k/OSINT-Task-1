# Publish to GitHub

Use the clean repository folder that contains `app.py`, `README.md` and `.env.example`. If you received a ZIP, extract it and open PowerShell in that folder. A GitHub account and [Git for Windows](https://git-scm.com/install/windows) are needed for the first push.

## 1. Create an empty GitHub repository

Select **New repository**, choose an owner and repository name, and select the visibility you intend. Leave GitHub's initialization options for a README, gitignore and license unchecked. This folder already contains its README and ignore file. The suggested repository name is `thewizard8k-osint`. [GitHub's repository creation guide](https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-new-repository)

## 2. Review and commit the files locally

```powershell
git init -b main
git add -- .gitignore .env.example README.md app.py requirements.txt backend frontend docs
git diff --cached --name-only
```

The staged file list should include `.env.example` and the project source and documentation. Keep `.env`, virtual environments, exported workbooks and local investigation files out of the commit. If something unexpected appears, remove it from staging and review the list again before committing.

```powershell
git commit -m "Initial TheWizard8k OSINT release"
```

If this is your first Git commit and Git requests your identity, set it for this repository. Replace the two example values with the name and commit email you want GitHub to show. Then retry the commit.

```powershell
git config user.name "Your Name"
git config user.email "your-commit-email@example.com"
```

## 3. Push the main branch

Copy the HTTPS URL from your new repository's **Quick Setup** page. Substitute that URL for the example below. Complete the GitHub sign-in prompt if Git Credential Manager requests it.

```powershell
git remote add origin https://github.com/YOUR-USERNAME/thewizard8k-osint.git
git remote -v
git push -u origin main
```

Refresh the repository page and confirm that the README, source directories, setup documentation and blank credential template appear. GitHub stores the repository source. The Flask dashboard runs locally using the setup guide.

[GitHub's guide to pushing existing local code](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github?platform=windows)  
[GitHub's authentication guide for Git Credential Manager](https://docs.github.com/en/get-started/git-basics/caching-your-github-credentials-in-git#windows)
