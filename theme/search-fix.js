(function () {
    // 1. 数据层注入 (保持现状，因为已经证明 @@@ 出现了)
    const FzfLib = window.fzf ? window.fzf.Fzf : (window.Fzf ? window.Fzf : null);
    function inject() {
        if (window.elasticlunr && FzfLib) {
            const originalLoad = elasticlunr.Index.load;
            elasticlunr.Index.load = function (index) {
                const docs = index.documentStore.docs;
                const fzfInstance = new FzfLib(Object.keys(docs), {
                    selector: (id) => {
                        const doc = docs[id];
                        return `${doc.title} ${doc.breadcrumbs} ${doc.body}`;
                    }
                });
                return {
                    search: function (term) {
                        if (!term) return [];
                        const regex = new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
                        return fzfInstance.find(term).map(entry => {
                            const doc = { ...docs[entry.item] };
                            // 埋入占位符
                            doc.body = doc.body.substring(0, 250).replace(regex, '@@@$1###');
                            return { doc: doc, ref: entry.item, score: entry.score };
                        });
                    }
                };
            };
            return true;
        }
        return false;
    }

    // 2. 自动化后处理：全局监听并还原 HTML
    function autoDecode() {
        // 直接在 body 中查找所有包含占位符的文本
        // 为了性能，我们先缩小范围到可能的搜索容器
        const walker = document.createTreeWalker(
            document.getElementById('searchresults') || document.body,
            NodeFilter.SHOW_TEXT,
            null,
            false
        );

        let node;
        const nodesToReplace = [];
        while (node = walker.nextNode()) {
            if (node.nodeValue.includes('@@@')) {
                nodesToReplace.push(node);
            }
        }

        nodesToReplace.forEach(textNode => {
            const parent = textNode.parentNode;
            if (parent && parent.tagName !== 'SCRIPT' && parent.tagName !== 'STYLE') {
                const tempDiv = document.createElement('span');
                tempDiv.innerHTML = textNode.nodeValue
                    .replace(/&/g, '&amp;') // 基础转义保护
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;')
                    .replace(/@@@/g, '<mark class="fzf-mark">')
                    .replace(/###/g, '</mark>');
                
                // 用生成的 HTML 替换纯文本节点
                while (tempDiv.firstChild) {
                    parent.insertBefore(tempDiv.firstChild, textNode);
                }
                parent.removeChild(textNode);
            }
        });
    }

    // 使用 MutationObserver 监听 DOM 变化，这比 setInterval 更灵敏
    const observer = new MutationObserver(() => {
        autoDecode();
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    const timer = setInterval(() => { if (inject()) clearInterval(timer); }, 50);
})();
