from setuptools import setup, find_packages

setup(
    name="logdoc",
    version="1.0.0",
    description="Memory-efficient DevOps log analysis CLI tool powered by LiteLLM & Gemini",
    author="DevOps Engineering",
    packages=find_packages(),
    python_requires=">=3.10",
    install_requires=[
        "typer>=0.9.0",
        "rich>=13.7.0",
        "litellm>=1.30.0",
        "pydantic>=2.0.0",
    ],
    entry_points={
        "console_scripts": [
            "logdoc=logdoc.cli:main",
        ],
    },
)
