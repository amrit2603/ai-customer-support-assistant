import streamlit as st
from support import app_graph

st.markdown("""
<style>
    .stTextArea textarea {
        font-size: 16px;
    }
    .stButton button {
        font-size: 16px;
        height: 3em;
    }
</style>
""", unsafe_allow_html=True)

# -------------------------
# -------------------------
# Streamlit UI
# -------------------------

st.set_page_config(page_title="AI Customer Support", page_icon="🤖", layout="wide")

st.markdown(
    """
    <h1 style='text-align: center;'>🤖 AI Customer Support Assistant</h1>
    <p style='text-align: center; color: gray;'>
        Automated query classification and response system
    </p>
    """,
    unsafe_allow_html=True
)

st.divider()

query = st.text_area("Enter your customer query below:", height=100)

if st.button("Submit Query", use_container_width=True) and query:

    with st.spinner("Processing your request..."):
        results = app_graph.invoke({"query": query})

    st.divider()

    col1, col2 = st.columns(2)

    with col1:
        st.markdown("### 📂 Category")
        st.success(results["category"])

    with col2:
        st.markdown("### 💬 Sentiment")
        sentiment = results["sentiment"]

        if "Negative" in sentiment:
            st.error(sentiment)
        elif "Positive" in sentiment:
            st.success(sentiment)
        else:
            st.info(sentiment)

    st.markdown("### 📝 Response")
    st.write(results["response"])